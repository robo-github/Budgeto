import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  API_CACHE_TTL_MS,
  API_DISCLAIMER,
  DEFAULT_INDIA_INFLATION_PERCENT,
  fetchWithZod,
  formatUpdatedAgo,
  getIndiaCpiInflation,
  parseWorldBankCpiRows,
} from '@/lib/api';

const memoryStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => memoryStore.get(key) ?? null),
  setItem: jest.fn(async (key: string, val: string) => {
    memoryStore.set(key, val);
  }),
  removeItem: jest.fn(async (key: string) => {
    memoryStore.delete(key);
  }),
}));

describe('lib/api & World Bank India CPI inflation', () => {
  beforeEach(() => {
    memoryStore.clear();
    jest.clearAllMocks();
  });

  it('computes 10-year average CPI inflation from World Bank rows', () => {
    const sampleRows = [
      { date: '2024', value: null }, // missing latest year should be skipped
      { date: '2023', value: 5.65 },
      { date: '2022', value: 6.7 },
      { date: '2021', value: 5.13 },
      { date: '2020', value: 6.62 },
      { date: '2019', value: 3.73 },
      { date: '2018', value: 3.94 },
      { date: '2017', value: 3.33 },
      { date: '2016', value: 4.95 },
      { date: '2015', value: 4.91 },
      { date: '2014', value: 6.67 },
      { date: '2013', value: 10.02 }, // 11th year -> excluded from 10y window
    ];

    const parsed = parseWorldBankCpiRows(sampleRows, 10);
    expect(parsed.yearsCount).toBe(10);
    expect(parsed.latestYear).toBe(2023);
    // (5.65+6.7+5.13+6.62+3.73+3.94+3.33+4.95+4.91+6.67)/10 = 5.163 -> 5.16
    expect(parsed.averageRatePercent).toBe(5.16);
  });

  it('caches live World Bank response for 30 days and serves cache offline without network', async () => {
    const mockFetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => [
        { page: 1, pages: 1, total: 2 },
        [
          { date: '2023', value: 5.5 },
          { date: '2022', value: 6.5 },
        ],
      ],
    })) as unknown as typeof fetch;

    const nowMs = Date.parse('2026-06-01T10:00:00.000Z');
    const first = await getIndiaCpiInflation({
      fetcher: mockFetch,
      nowMs,
      retryBackoffBaseMs: 0,
    });

    expect(first.status).toBe('live');
    expect(first.data.averageRatePercent).toBe(6);
    expect(first.isDefaultEstimate).toBe(false);
    expect(first.disclaimer).toBe(API_DISCLAIMER);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Second call 5 days later (< 30 days TTL) uses cache without hitting fetch
    const failingFetch = jest.fn(async () => {
      throw new Error('Offline');
    }) as unknown as typeof fetch;

    const second = await getIndiaCpiInflation({
      fetcher: failingFetch,
      nowMs: nowMs + 5 * 24 * 60 * 60 * 1000,
      retryBackoffBaseMs: 0,
    });
    expect(second.status).toBe('cached');
    expect(second.data.averageRatePercent).toBe(6);
    expect(failingFetch).not.toHaveBeenCalled();

    // After 31 days (expired TTL) + network failure -> returns stale cache
    const stale = await getIndiaCpiInflation({
      fetcher: failingFetch,
      nowMs: nowMs + API_CACHE_TTL_MS.inflation + 1000,
      retryBackoffBaseMs: 0,
    });
    expect(stale.status).toBe('stale');
    expect(stale.data.averageRatePercent).toBe(6);
    expect(stale.isDefaultEstimate).toBe(false);
    expect(failingFetch).toHaveBeenCalledTimes(3); // 1 initial + 2 retries
  });

  it('falls back to 6% default estimate when offline with no cache or invalid zod shape', async () => {
    const failingFetch = jest.fn(async () => {
      throw new Error('No internet');
    }) as unknown as typeof fetch;

    const offlineFallback = await getIndiaCpiInflation({
      fetcher: failingFetch,
      retryBackoffBaseMs: 0,
    });
    expect(offlineFallback.status).toBe('fallback');
    expect(offlineFallback.data.averageRatePercent).toBe(
      DEFAULT_INDIA_INFLATION_PERCENT
    );
    expect(offlineFallback.isDefaultEstimate).toBe(true);

    // Malformed shape should fail zod validation cleanly
    const malformedFetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ unexpected: true }),
    })) as unknown as typeof fetch;

    const result = await getIndiaCpiInflation({
      forceRefresh: true,
      fetcher: malformedFetch,
      retryBackoffBaseMs: 0,
    });
    expect(result.status).toBe('fallback');
    expect(result.isDefaultEstimate).toBe(true);
    expect(result.data.averageRatePercent).toBe(6);
    expect(AsyncStorage.getItem).toHaveBeenCalled();
  });

  it('retries transient HTTP 500 up to maxRetries and returns validated payload on recovery', async () => {
    let attempts = 0;
    const flakyFetch = jest.fn(async () => {
      attempts += 1;
      if (attempts < 3) {
        return { ok: false, status: 500, json: async () => ({}) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      };
    }) as unknown as typeof fetch;

    const { z } = await import('zod');
    const res = await fetchWithZod({
      url: 'https://example.test/api',
      schema: z.object({ ok: z.boolean() }),
      maxRetries: 2,
      backoffBaseMs: 0,
      fetcher: flakyFetch,
    });

    expect(res).toEqual({ ok: true, data: { ok: true } });
    expect(attempts).toBe(3);
  });

  it('formats updated ago labels cleanly', () => {
    const base = Date.parse('2026-06-01T12:00:00.000Z');
    expect(formatUpdatedAgo('2026-06-01T11:59:40.000Z', base)).toBe('Just now');
    expect(formatUpdatedAgo('2026-06-01T11:45:00.000Z', base)).toBe('15m ago');
    expect(formatUpdatedAgo('2026-06-01T09:00:00.000Z', base)).toBe('3h ago');
    expect(formatUpdatedAgo('2026-05-30T12:00:00.000Z', base)).toBe('2d ago');
  });
});

