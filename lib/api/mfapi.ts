import { z } from 'zod';

import {
  isCacheEntryFresh,
  readApiCache,
  writeApiCache,
} from './cache';
import { fetchWithZod } from './client';
import { API_CACHE_TTL_MS, API_CONFIG, API_DISCLAIMER } from './config';

export interface ExampleFundInfo {
  schemeCode: number;
  schemeName: string;
  categoryLabel: string;
}

/**
 * Educational pinned funds ("Examples for learning") — never buy/sell recommendations.
 */
export const PINNED_EXAMPLE_FUNDS: ExampleFundInfo[] = [
  {
    schemeCode: 120716,
    schemeName: 'UTI Nifty 50 Index Fund - Direct Plan - Growth',
    categoryLabel: 'Nifty 50 Index',
  },
  {
    schemeCode: 119063,
    schemeName: 'HDFC Index Fund - Nifty 50 Plan - Direct Plan',
    categoryLabel: 'Nifty 50 Index',
  },
  {
    schemeCode: 120620,
    schemeName: 'ICICI Prudential Nifty 50 Index Fund - Direct Plan - Growth',
    categoryLabel: 'Nifty 50 Index',
  },
  {
    schemeCode: 119827,
    schemeName: 'SBI Nifty Index Fund - Direct Plan - Growth',
    categoryLabel: 'Nifty 50 Index',
  },
];

const mfSearchItemSchema = z.object({
  schemeCode: z.number().int().positive(),
  schemeName: z.string().min(1),
});

const mfSearchResponseSchema = z.array(mfSearchItemSchema);

const mfHistoryResponseSchema = z.object({
  meta: z.object({
    fund_house: z.string().optional(),
    scheme_type: z.string().optional(),
    scheme_category: z.string().optional(),
    scheme_code: z.number().optional(),
    scheme_name: z.string().min(1),
  }),
  data: z.array(
    z.object({
      date: z.string().min(8),
      nav: z.string().min(1),
    })
  ),
  status: z.string().optional(),
});

export const navPointSchema = z.object({
  dateIso: z.string().min(10),
  nav: z.number().positive(),
});

export const fundHistoryPayloadSchema = z.object({
  schemeCode: z.number().int().positive(),
  schemeName: z.string().min(1),
  fundHouse: z.string().optional(),
  category: z.string().optional(),
  navAsc: z.array(navPointSchema),
});

export type NavPoint = z.infer<typeof navPointSchema>;
export type FundHistoryPayload = z.infer<typeof fundHistoryPayloadSchema>;
export type MfSearchItem = z.infer<typeof mfSearchItemSchema>;

export interface FundHistoryResult {
  status: 'live' | 'cached' | 'stale' | 'unavailable';
  data: FundHistoryPayload | null;
  fetchedAtIso?: string;
  disclaimer: string;
  errorMessage?: string;
}

/**
 * Parses MFAPI date format "dd-mm-yyyy" into ISO "YYYY-MM-DD", returning null if invalid.
 */
export function parseMfapiDateToIso(rawDate: string): string | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(rawDate.trim());
  if (!match) return null;
  const [, ddStr = '', mmStr = '', yyyyStr = ''] = match;
  const day = Number.parseInt(ddStr, 10);
  const month = Number.parseInt(mmStr, 10);
  const year = Number.parseInt(yyyyStr, 10);

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${yyyyStr}-${mmStr}-${ddStr}`;
}

export function normalizeMfapiHistory(
  schemeCode: number,
  raw: z.infer<typeof mfHistoryResponseSchema>
): FundHistoryPayload {
  const byDate = new Map<string, number>();

  for (const row of raw.data) {
    const dateIso = parseMfapiDateToIso(row.date);
    const navVal = Number.parseFloat(row.nav);
    if (!dateIso || !Number.isFinite(navVal) || navVal <= 0) {
      continue;
    }
    byDate.set(dateIso, navVal);
  }

  const navAsc: NavPoint[] = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateIso, nav]) => ({ dateIso, nav }));

  return {
    schemeCode,
    schemeName: raw.meta.scheme_name,
    fundHouse: raw.meta.fund_house,
    category: raw.meta.scheme_category,
    navAsc,
  };
}

export async function searchMutualFunds(
  query: string,
  options?: { fetcher?: typeof fetch; backoffBaseMs?: number }
): Promise<{ ok: boolean; items: MfSearchItem[]; error?: string }> {
  const clean = query.trim();
  if (clean.length < 2) {
    return {
      ok: true,
      items: PINNED_EXAMPLE_FUNDS.map((f) => ({
        schemeCode: f.schemeCode,
        schemeName: f.schemeName,
      })),
    };
  }

  const url = `${API_CONFIG.mfapiBaseUrl}/mf/search?q=${encodeURIComponent(clean)}`;
  const res = await fetchWithZod({
    url,
    schema: mfSearchResponseSchema,
    fetcher: options?.fetcher,
    backoffBaseMs: options?.backoffBaseMs,
  });

  if (!res.ok) {
    return { ok: false, items: [], error: res.error };
  }

  return { ok: true, items: res.data.slice(0, 25) };
}

export async function getMutualFundHistory(
  schemeCode: number,
  options?: {
    forceRefresh?: boolean;
    fetcher?: typeof fetch;
    nowMs?: number;
    backoffBaseMs?: number;
  }
): Promise<FundHistoryResult> {
  const cacheKey = `mfapi.scheme.${schemeCode}`;
  const nowMs = options?.nowMs ?? Date.now();
  const forceRefresh = options?.forceRefresh ?? false;

  const cached = await readApiCache(cacheKey, fundHistoryPayloadSchema);
  if (
    !forceRefresh &&
    cached &&
    isCacheEntryFresh(cached.fetchedAtIso, cached.ttlMs, nowMs)
  ) {
    return {
      status: 'cached',
      data: cached.data,
      fetchedAtIso: cached.fetchedAtIso,
      disclaimer: API_DISCLAIMER,
    };
  }

  const url = `${API_CONFIG.mfapiBaseUrl}/mf/${schemeCode}`;
  const res = await fetchWithZod({
    url,
    schema: mfHistoryResponseSchema,
    fetcher: options?.fetcher,
    backoffBaseMs: options?.backoffBaseMs,
  });

  if (res.ok) {
    const normalized = normalizeMfapiHistory(schemeCode, res.data);
    if (normalized.navAsc.length > 0) {
      const saved = await writeApiCache(
        cacheKey,
        normalized,
        API_CACHE_TTL_MS.nav,
        new Date(nowMs).toISOString()
      );
      return {
        status: 'live',
        data: saved.data,
        fetchedAtIso: saved.fetchedAtIso,
        disclaimer: API_DISCLAIMER,
      };
    }
  }

  if (cached) {
    return {
      status: 'stale',
      data: cached.data,
      fetchedAtIso: cached.fetchedAtIso,
      disclaimer: API_DISCLAIMER,
      errorMessage: res.ok ? 'Empty NAV series' : res.error,
    };
  }

  return {
    status: 'unavailable',
    data: null,
    disclaimer: API_DISCLAIMER,
    errorMessage: res.ok ? 'No NAV history available' : res.error,
  };
}

