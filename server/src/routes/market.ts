import { Request, Response, Router } from 'express';
import NodeCache from 'node-cache';
import { z } from 'zod';

import { ServerEnv } from '../config/env';
import { marketRateLimiter } from '../middleware/auth';

const TROY_OUNCE_GRAMS = 31.1034768;
const DISCLAIMER = 'Estimates & delayed market quotes — not financial advice';

const marketCache = new NodeCache({ stdTTL: 900, checkperiod: 120 });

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

export function createMarketRouter(env: ServerEnv): Router {
  const router = Router();
  router.use(marketRateLimiter);

  router.get('/metals', async (_req: Request, res: Response) => {
    const cacheKey = 'metals.inr.v1';
    const cached = marketCache.get<MetalsQuotePayload>(cacheKey);
    if (cached) {
      res.json(cached);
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
        message: 'Set METALPRICE_API_KEY in server/.env to enable live Gold & Silver quotes.',
      } satisfies MetalsQuotePayload);
      return;
    }

    try {
      const url = `https://api.metalpriceapi.com/v1/latest?api_key=${encodeURIComponent(
        env.metalpriceApiKey
      )}&base=INR&currencies=XAU,XAG`;
      const resp = await fetch(url);
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const raw: unknown = await resp.json();
      const parsed = metalpriceSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error('Unexpected metal API shape');
      }

      const rates = parsed.data.rates;
      const inrPerOunceGold =
        rates.INRXAU ?? (rates.XAU ? 1 / rates.XAU : 0);
      const inrPerOunceSilver =
        rates.INRXAG ?? (rates.XAG ? 1 / rates.XAG : 0);

      if (inrPerOunceGold <= 0 || inrPerOunceSilver <= 0) {
        throw new Error('Missing XAU/XAG rates');
      }

      const computed = computeIndianMetalRates({
        inrPerOunceGold,
        inrPerOunceSilver,
      });

      const payload: MetalsQuotePayload = {
        status: 'live',
        ...computed,
        asOfIso: new Date().toISOString(),
        disclaimer: DISCLAIMER,
      };
      marketCache.set(cacheKey, payload, 3600); // 1 hour cache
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
    const rawSymbols =
      typeof req.query.symbols === 'string' && req.query.symbols.trim()
        ? req.query.symbols.trim()
        : DEFAULT_TWELVEDATA_SYMBOLS;
    const cacheKey = `indices.${rawSymbols}`;
    const cached = marketCache.get<IndicesQuotePayload>(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    if (!env.twelvedataApiKey) {
      res.json({
        status: 'unconfigured',
        items: [],
        asOfIso: new Date().toISOString(),
        disclaimer: DISCLAIMER,
        message: 'Set TWELVEDATA_API_KEY in server/.env to enable live Nifty/Sensex & watchlist quotes.',
      } satisfies IndicesQuotePayload);
      return;
    }

    try {
      const symbolList = rawSymbols
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8);

      const items: IndexQuoteItem[] = [];
      let lastUpstreamError: string | undefined;

      for (const sym of symbolList) {
        const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(
          sym
        )}&apikey=${encodeURIComponent(env.twelvedataApiKey)}`;
        const resp = await fetch(url);
        if (!resp.ok) {
          lastUpstreamError = `Twelve Data HTTP ${resp.status}`;
          continue;
        }
        const json: unknown = await resp.json();
        const parsed = twelveDataQuoteSchema.safeParse(json);
        if (!parsed.success) continue;
        if (parsed.data.status === 'error') {
          lastUpstreamError = parsed.data.message ?? lastUpstreamError;
          continue;
        }

        const price = Number(parsed.data.close ?? 0);
        const change = Number(parsed.data.change ?? 0);
        const percentChange = Number(parsed.data.percent_change ?? 0);
        if (!Number.isFinite(price) || price <= 0) continue;

        items.push({
          symbol: parsed.data.symbol ?? sym,
          name: parsed.data.name ?? sym,
          price,
          change: Number.isFinite(change) ? change : 0,
          percentChange: Number.isFinite(percentChange) ? percentChange : 0,
        });
      }

      const payload: IndicesQuotePayload = {
        status: items.length > 0 ? 'live' : 'error',
        items,
        asOfIso: new Date().toISOString(),
        disclaimer: DISCLAIMER,
        ...(items.length === 0
          ? {
              message:
                lastUpstreamError ??
                'No live equity quotes returned for requested symbols.',
            }
          : {}),
      };
      if (items.length > 0) {
        marketCache.set(cacheKey, payload, 180); // 3 min cache balances live ticker freshness & 800/day quota
      }
      res.json(payload);
    } catch {
      res.status(502).json({
        status: 'error',
        items: [],
        asOfIso: new Date().toISOString(),
        disclaimer: DISCLAIMER,
        message: 'Could not reach equity quote upstream right now.',
      } satisfies IndicesQuotePayload);
    }
  });

  return router;
}
