import { z } from 'zod';

import {
  isCacheEntryFresh,
  readApiCache,
  writeApiCache,
} from './cache';
import { fetchWithZod } from './client';
import { API_CACHE_TTL_MS, API_CONFIG, API_DISCLAIMER } from './config';

const FX_CACHE_KEY = 'frankfurter.rates.usd.v1';

export const SUPPORTED_CURRENCIES = [
  { code: 'INR', label: 'Indian Rupee', symbol: '₹' },
  { code: 'USD', label: 'US Dollar', symbol: '$' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'GBP', label: 'British Pound', symbol: '£' },
  { code: 'SGD', label: 'Singapore Dollar', symbol: 'S$' },
  { code: 'JPY', label: 'Japanese Yen', symbol: '¥' },
] as const;

export type FxCurrencyCode = (typeof SUPPORTED_CURRENCIES)[number]['code'];

const frankfurterResponseSchema = z.object({
  amount: z.number(),
  base: z.string().min(3),
  date: z.string().min(8),
  rates: z.record(z.string(), z.number().positive()),
});

export type FxRatesPayload = z.infer<typeof frankfurterResponseSchema>;

export interface FxRatesResult {
  status: 'live' | 'cached' | 'stale' | 'unavailable';
  data: FxRatesPayload | null;
  fetchedAtIso?: string;
  disclaimer: string;
  errorMessage?: string;
}

export async function getCurrencyRates(options?: {
  forceRefresh?: boolean;
  fetcher?: typeof fetch;
  nowMs?: number;
  backoffBaseMs?: number;
}): Promise<FxRatesResult> {
  const nowMs = options?.nowMs ?? Date.now();
  const forceRefresh = options?.forceRefresh ?? false;

  const cached = await readApiCache(FX_CACHE_KEY, frankfurterResponseSchema);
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

  const url = `${API_CONFIG.frankfurterBaseUrl}/latest?base=USD&symbols=INR,EUR,GBP,SGD,JPY`;
  const res = await fetchWithZod({
    url,
    schema: frankfurterResponseSchema,
    fetcher: options?.fetcher,
    backoffBaseMs: options?.backoffBaseMs,
  });

  if (res.ok) {
    const normalized: FxRatesPayload = {
      ...res.data,
      rates: { ...res.data.rates, [res.data.base]: 1 },
    };
    const saved = await writeApiCache(
      FX_CACHE_KEY,
      normalized,
      API_CACHE_TTL_MS.currency,
      new Date(nowMs).toISOString()
    );
    return {
      status: 'live',
      data: saved.data,
      fetchedAtIso: saved.fetchedAtIso,
      disclaimer: API_DISCLAIMER,
    };
  }

  if (cached) {
    return {
      status: 'stale',
      data: cached.data,
      fetchedAtIso: cached.fetchedAtIso,
      disclaimer: API_DISCLAIMER,
      errorMessage: res.error,
    };
  }

  return {
    status: 'unavailable',
    data: null,
    disclaimer: API_DISCLAIMER,
    errorMessage: res.error,
  };
}

export function convertFxAmount(
  amount: number,
  fromCode: string,
  toCode: string,
  payload: FxRatesPayload
): number | null {
  if (!Number.isFinite(amount) || amount < 0) return null;
  if (fromCode === toCode) return amount;
  const fromRate = fromCode === payload.base ? 1 : payload.rates[fromCode];
  const toRate = toCode === payload.base ? 1 : payload.rates[toCode];
  if (!fromRate || !toRate || fromRate <= 0 || toRate <= 0) {
    return null;
  }
  return (amount / fromRate) * toRate;
}

