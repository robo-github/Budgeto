import { Request, Response, Router } from 'express';
import NodeCache from 'node-cache';
import { z } from 'zod';

import { ServerEnv } from '../config/env';
import { marketRateLimiter } from '../middleware/auth';

const TROY_OUNCE_GRAMS = 31.1034768;
const DISCLAIMER = 'Estimates & delayed market quotes — not financial advice';
const EXTERNAL_FETCH_TIMEOUT_MS = 8_000;
const SYMBOLS_QUERY_REGEX = /^[A-Za-z0-9.,/_-]{1,80}$/;

interface CacheEntry<T> {
  payload: T;
  freshUntilMs: number;
}

const marketCache = new NodeCache({ stdTTL: 43_200, checkperiod: 300 });
const inflightRefreshes = new Map<string, Promise<unknown>>();

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = EXTERNAL_FETCH_TIMEOUT_MS
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return (await resp.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

export interface MetalsQuotePayload {
  status: 'live' | 'unconfigured' | 'error';
  gold24kPer10gInr: number | null;
  gold22kPer10gInr: number | null;
  silverPerKgInr: number | null;
  asOfIso: string;
  disclaimer: string;
  message?: string;
}

export interface IndexQuoteItem {
  symbol: string;
  name: string;
  price: number;
  change: number;
  percentChange: number;
}

export interface IndicesQuotePayload {
  status: 'live' | 'unconfigured' | 'error';
  items: IndexQuoteItem[];
  asOfIso: string;
  disclaimer: string;
  message?: string;
}

const metalpriceSchema = z.object({
  success: z.boolean().optional(),
  rates: z
    .object({
      INRXAU: z.number().positive().optional(),
      INRXAG: z.number().positive().optional(),
      XAU: z.number().positive().optional(),
      XAG: z.number().positive().optional(),
    })
    .passthrough(),
});

const twelveDataQuoteSchema = z.object({
  symbol: z.string().optional(),
  name: z.string().optional(),
  close: z.union([z.string(), z.number()]).optional(),
  change: z.union([z.string(), z.number()]).optional(),
  percent_change: z.union([z.string(), z.number()]).optional(),
  status: z.string().optional(),
  message: z.string().optional(),
});

const DEFAULT_TWELVEDATA_SYMBOLS = 'INDY,INDA,INFY,USD/INR';

/**
 * Converts per-troy-ounce INR prices into Indian market benchmark units:
 * Gold 24K & 22K per 10 grams, and Silver per 1 kilogram.
 */
export function computeIndianMetalRates(params: {
  inrPerOunceGold: number;
  inrPerOunceSilver: number;
}): {
  gold24kPer10gInr: number;
  gold22kPer10gInr: number;
  silverPerKgInr: number;
} {
  const gold24kPer10gInr = Math.round(
    (params.inrPerOunceGold / TROY_OUNCE_GRAMS) * 10
  );
  const gold22kPer10gInr = Math.round(gold24kPer10gInr * (22 / 24));
  const silverPerKgInr = Math.round(
    (params.inrPerOunceSilver / TROY_OUNCE_GRAMS) * 1000
  );
  return {
    gold24kPer10gInr,
    gold22kPer10gInr,
    silverPerKgInr,
  };
}

async function fetchLiveMetalsPayload(
  apiKey: string
): Promise<MetalsQuotePayload> {
  const url = `https://api.metalpriceapi.com/v1/latest?api_key=${encodeURIComponent(
    apiKey
  )}&base=INR&currencies=XAU,XAG`;
  const raw = await fetchJsonWithTimeout(url);
  const parsed = metalpriceSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error('Unexpected metal API shape');
  }

  const rates = parsed.data.rates;
  const inrPerOunceGold = rates.INRXAU ?? (rates.XAU ? 1 / rates.XAU : 0);
  const inrPerOunceSilver = rates.INRXAG ?? (rates.XAG ? 1 / rates.XAG : 0);

  if (inrPerOunceGold <= 0 || inrPerOunceSilver <= 0) {
    throw new Error('Missing XAU/XAG rates');
  }

  const computed = computeIndianMetalRates({
    inrPerOunceGold,
    inrPerOunceSilver,
  });

  return {
    status: 'live',
    ...computed,
    asOfIso: new Date().toISOString(),
    disclaimer: DISCLAIMER,
  };
}

async function fetchLiveIndicesPayload(
  apiKey: string,
  symbolList: string[]
): Promise<IndicesQuotePayload> {
  const settled = await Promise.allSettled(
    symbolList.map(async (sym): Promise<IndexQuoteItem | null> => {
      const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(
        sym
      )}&apikey=${encodeURIComponent(apiKey)}`;
      const json = await fetchJsonWithTimeout(url);
      const parsed = twelveDataQuoteSchema.safeParse(json);
      if (!parsed.success || parsed.data.status === 'error') {
        return null;
      }

      const price = Number(parsed.data.close ?? 0);
      const change = Number(parsed.data.change ?? 0);
      const percentChange = Number(parsed.data.percent_change ?? 0);
      if (!Number.isFinite(price) || price <= 0) return null;

      return {
        symbol: parsed.data.symbol ?? sym,
        name: parsed.data.name ?? sym,
        price,
        change: Number.isFinite(change) ? change : 0,
        percentChange: Number.isFinite(percentChange) ? percentChange : 0,
      };
    })
  );

  const items = settled
    .filter(
      (res): res is PromiseFulfilledResult<IndexQuoteItem | null> =>
        res.status === 'fulfilled'
    )
    .map((res) => res.value)
    .filter((item): item is IndexQuoteItem => item !== null);

  return {
    status: items.length > 0 ? 'live' : 'error',
    items,
    asOfIso: new Date().toISOString(),
    disclaimer: DISCLAIMER,
    ...(items.length === 0
      ? { message: 'No live equity quotes available right now.' }
      : {}),
  };
}

function triggerBackgroundRefresh<T>(
  cacheKey: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
  shouldCache: (val: T) => boolean
): void {
  if (inflightRefreshes.has(cacheKey)) return;
  const work = fetcher()
    .then((payload) => {
      if (shouldCache(payload)) {
        marketCache.set<CacheEntry<T>>(cacheKey, {
          payload,
          freshUntilMs: Date.now() + ttlMs,
        });
      }
    })
    .catch(() => {
      // Keep serving last known good stale payload if upstream refresh fails
    })
    .finally(() => {
      inflightRefreshes.delete(cacheKey);
    });
  inflightRefreshes.set(cacheKey, work);
}

export function createMarketRouter(env: ServerEnv): Router {
  const router = Router();
  router.use(marketRateLimiter);

  router.get('/metals', async (_req: Request, res: Response) => {
    const cacheKey = 'metals.inr.v2';
    const entry = marketCache.get<CacheEntry<MetalsQuotePayload>>(cacheKey);
    if (entry) {
      if (Date.now() > entry.freshUntilMs && env.metalpriceApiKey) {
        triggerBackgroundRefresh(
          cacheKey,
          3_600_000,
          () => fetchLiveMetalsPayload(env.metalpriceApiKey),
          (p) => p.status === 'live'
        );
      }
      res.json(entry.payload);
      return;
    }

    if (!env.metalpriceApiKey) {
      res.json({
        status: 'unconfigured',
        gold24kPer10gInr: null,
        gold22kPer10gInr: null,
        silverPerKgInr: null,
        asOfIso: new Date().toISOString(),
        disclaimer: DISCLAIMER,
        message: 'Live Gold & Silver quotes are not enabled on this server.',
      } satisfies MetalsQuotePayload);
      return;
    }

    try {
      const payload = await fetchLiveMetalsPayload(env.metalpriceApiKey);
      marketCache.set<CacheEntry<MetalsQuotePayload>>(cacheKey, {
        payload,
        freshUntilMs: Date.now() + 3_600_000,
      });
      res.json(payload);
    } catch {
      res.status(502).json({
        status: 'error',
        gold24kPer10gInr: null,
        gold22kPer10gInr: null,
        silverPerKgInr: null,
        asOfIso: new Date().toISOString(),
        disclaimer: DISCLAIMER,
        message: 'Could not reach metal price upstream right now.',
      } satisfies MetalsQuotePayload);
    }
  });

  router.get('/indices', async (req: Request, res: Response) => {
    const rawParam =
      typeof req.query.symbols === 'string' ? req.query.symbols.trim() : '';
    if (rawParam && !SYMBOLS_QUERY_REGEX.test(rawParam)) {
      res.status(400).json({
        status: 'error',
        items: [],
        asOfIso: new Date().toISOString(),
        disclaimer: DISCLAIMER,
        message: 'Invalid market symbols query.',
      } satisfies IndicesQuotePayload);
      return;
    }

    const rawSymbols = rawParam || DEFAULT_TWELVEDATA_SYMBOLS;
    const cacheKey = `indices.${rawSymbols}`;
    const entry = marketCache.get<CacheEntry<IndicesQuotePayload>>(cacheKey);
    const symbolList = rawSymbols
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);

    if (entry) {
      if (Date.now() > entry.freshUntilMs && env.twelvedataApiKey) {
        triggerBackgroundRefresh(
          cacheKey,
          180_000,
          () => fetchLiveIndicesPayload(env.twelvedataApiKey, symbolList),
          (p) => p.items.length > 0
        );
      }
      res.json(entry.payload);
      return;
    }

    if (!env.twelvedataApiKey) {
      res.json({
        status: 'unconfigured',
        items: [],
        asOfIso: new Date().toISOString(),
        disclaimer: DISCLAIMER,
        message: 'Live market index quotes are not enabled on this server.',
      } satisfies IndicesQuotePayload);
      return;
    }

    try {
      const payload = await fetchLiveIndicesPayload(
        env.twelvedataApiKey,
        symbolList
      );
      if (payload.items.length > 0) {
        marketCache.set<CacheEntry<IndicesQuotePayload>>(cacheKey, {
          payload,
          freshUntilMs: Date.now() + 180_000,
        });
      }
      res.json(payload);
    } catch {
      res.status(502).json({
        status: 'error',
        items: [],
        asOfIso: new Date().toISOString(),
        disclaimer: DISCLAIMER,
        message: 'Could not reach equity market upstream right now.',
      } satisfies IndicesQuotePayload);
    }
  });

  return router;
}
