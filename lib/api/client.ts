import { z } from 'zod';

import { API_CONFIG } from './config';

export type ApiErrorKind = 'network' | 'timeout' | 'http' | 'validation';

export type ApiFetchResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: ApiErrorKind; error: string; statusCode?: number };

export interface FetchWithZodOptions<T> {
  url: string;
  schema: z.ZodType<T>;
  timeoutMs?: number;
  maxRetries?: number;
  backoffBaseMs?: number;
  fetcher?: typeof fetch;
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithZod<T>({
  url,
  schema,
  timeoutMs = API_CONFIG.timeoutMs,
  maxRetries = API_CONFIG.maxRetries,
  backoffBaseMs = API_CONFIG.retryBackoffBaseMs,
  fetcher = fetch,
}: FetchWithZodOptions<T>): Promise<ApiFetchResult<T>> {
  let lastFailure: ApiFetchResult<T> = {
    ok: false,
    kind: 'network',
    error: 'Network request failed',
  };

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetcher(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (!response.ok) {
        lastFailure = {
          ok: false,
          kind: 'http',
          statusCode: response.status,
          error: `HTTP ${response.status}`,
        };
        // Only retry 5xx or 429 transient errors
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
          return lastFailure;
        }
      } else {
        const rawJson: unknown = await response.json();
        const parsed = schema.safeParse(rawJson);
        if (!parsed.success) {
          return {
            ok: false,
            kind: 'validation',
            error: 'Unexpected response format from server',
          };
        }
        return { ok: true, data: parsed.data };
      }
    } catch (err) {
      clearTimeout(timer);
      const isAbort =
        err instanceof Error &&
        (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));
      lastFailure = {
        ok: false,
        kind: isAbort ? 'timeout' : 'network',
        error: isAbort
          ? 'Request timed out'
          : err instanceof Error
            ? err.message
            : 'Network error',
      };
    }

    if (attempt < maxRetries && backoffBaseMs > 0) {
      await waitMs(backoffBaseMs * Math.pow(2, attempt));
    }
  }

  return lastFailure;
}

