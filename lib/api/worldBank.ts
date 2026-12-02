import { z } from 'zod';

import {
  isCacheEntryFresh,
  readApiCache,
  writeApiCache,
} from './cache';
import { fetchWithZod } from './client';
import {
  API_CACHE_TTL_MS,
  API_CONFIG,
  API_DISCLAIMER,
  DEFAULT_INDIA_INFLATION_PERCENT,
} from './config';

const INFLATION_CACHE_KEY = 'worldbank.in.cpi.v1';

const worldBankRowSchema = z.object({
  date: z.string().min(4),
  value: z.number().nullable(),
});

const worldBankResponseSchema = z.tuple([
  z.object({
    page: z.number().optional(),
    pages: z.number().optional(),
    per_page: z.union([z.number(), z.string()]).optional(),
    total: z.number().optional(),
  }),
  z.array(worldBankRowSchema),
]);

export const indiaInflationDataSchema = z.object({
  averageRatePercent: z.number(),
  yearsCount: z.number().int().positive(),
  latestYear: z.number().int(),
  series: z.array(
    z.object({
      year: z.number().int(),
      ratePercent: z.number(),
    })
  ),
});

export type IndiaInflationData = z.infer<typeof indiaInflationDataSchema>;

export type ApiDataStatus = 'live' | 'cached' | 'stale' | 'fallback';

export interface IndiaInflationResult {
  status: ApiDataStatus;
  data: IndiaInflationData;
  fetchedAtIso: string;
  isDefaultEstimate: boolean;
  disclaimer: string;
  errorMessage?: string;
}

export const WORLD_BANK_INDIA_CPI_URL = `${API_CONFIG.worldBankBaseUrl}/country/IN/indicator/FP.CPI.TOTL.ZG?format=json&per_page=60`;

export function parseWorldBankCpiRows(
  rows: { date: string; value: number | null }[],
  yearsWindow: number = 10
): IndiaInflationData {
  const cleaned = rows
    .map((row) => ({
      year: Number.parseInt(row.date, 10),
      ratePercent: row.value,
    }))
    .filter(
      (item): item is { year: number; ratePercent: number } =>
        Number.isInteger(item.year) &&
        item.ratePercent !== null &&
        Number.isFinite(item.ratePercent)
    )
    .sort((a, b) => b.year - a.year)
    .slice(0, yearsWindow);

  if (cleaned.length === 0) {
    throw new Error('No valid CPI inflation rows returned');
  }

  const sum = cleaned.reduce((acc, item) => acc + item.ratePercent, 0);
  const averageRatePercent = Math.round((sum / cleaned.length) * 100) / 100;

  return {
    averageRatePercent,
    yearsCount: cleaned.length,
    latestYear: cleaned[0]?.year ?? new Date().getFullYear() - 1,
    series: cleaned,
  };
}

export function createFallbackIndiaInflationData(): IndiaInflationData {
  const currentYear = new Date().getFullYear();
  return {
    averageRatePercent: DEFAULT_INDIA_INFLATION_PERCENT,
    yearsCount: 10,
    latestYear: currentYear - 1,
    series: [],
  };
}

export async function getIndiaCpiInflation(options?: {
  forceRefresh?: boolean;
  fetcher?: typeof fetch;
  nowMs?: number;
  retryBackoffBaseMs?: number;
}): Promise<IndiaInflationResult> {
  const forceRefresh = options?.forceRefresh ?? false;
  const nowMs = options?.nowMs ?? Date.now();

  const cached = await readApiCache(
    INFLATION_CACHE_KEY,
    indiaInflationDataSchema
  );

  if (
    !forceRefresh &&
    cached &&
    isCacheEntryFresh(cached.fetchedAtIso, cached.ttlMs, nowMs)
  ) {
    return {
      status: 'cached',
      data: cached.data,
      fetchedAtIso: cached.fetchedAtIso,
      isDefaultEstimate: false,
      disclaimer: API_DISCLAIMER,
    };
  }

  const fetched = await fetchWithZod({
    url: WORLD_BANK_INDIA_CPI_URL,
    schema: worldBankResponseSchema,
    fetcher: options?.fetcher,
    backoffBaseMs: options?.retryBackoffBaseMs,
  });

  if (fetched.ok) {
    try {
      const parsedData = parseWorldBankCpiRows(fetched.data[1], 10);
      const saved = await writeApiCache(
        INFLATION_CACHE_KEY,
        parsedData,
        API_CACHE_TTL_MS.inflation,
        new Date(nowMs).toISOString()
      );
      return {
        status: 'live',
        data: saved.data,
        fetchedAtIso: saved.fetchedAtIso,
        isDefaultEstimate: false,
        disclaimer: API_DISCLAIMER,
      };
    } catch (parseErr) {
      if (cached) {
        return {
          status: 'stale',
          data: cached.data,
          fetchedAtIso: cached.fetchedAtIso,
          isDefaultEstimate: false,
          disclaimer: API_DISCLAIMER,
          errorMessage:
            parseErr instanceof Error ? parseErr.message : 'Invalid CPI series',
        };
      }
      return {
        status: 'fallback',
        data: createFallbackIndiaInflationData(),
        fetchedAtIso: new Date(nowMs).toISOString(),
        isDefaultEstimate: true,
        disclaimer: API_DISCLAIMER,
        errorMessage: 'Using 6% default estimate (invalid CPI data)',
      };
    }
  }

  if (cached) {
    return {
      status: 'stale',
      data: cached.data,
      fetchedAtIso: cached.fetchedAtIso,
      isDefaultEstimate: false,
      disclaimer: API_DISCLAIMER,
      errorMessage: fetched.error,
    };
  }

  return {
    status: 'fallback',
    data: createFallbackIndiaInflationData(),
    fetchedAtIso: new Date(nowMs).toISOString(),
    isDefaultEstimate: true,
    disclaimer: API_DISCLAIMER,
    errorMessage: fetched.error,
  };
}
