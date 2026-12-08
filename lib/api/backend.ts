import { z } from 'zod';

import { parseAndValidateBackupJson } from '@/lib/export/backupValidation';
import { AppDataSnapshot, TradeEntry } from '@/types';

import { API_CONFIG } from './config';

export const cloudUserSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  avatarUrl: z.string().optional(),
  authProvider: z.enum(['email', 'google', 'both']).or(z.string()),
});

export type CloudUser = z.infer<typeof cloudUserSchema>;

const authResponseSchema = z.object({
  token: z.string().min(10),
  user: cloudUserSchema,
});

const meResponseSchema = z.object({
  user: cloudUserSchema,
});

const simpleOkSchema = z.object({
  ok: z.boolean(),
  message: z.string().optional(),
});

export const notionDataSourceRefSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
});

export const notionStatusSchema = z.object({
  connected: z.boolean(),
  requiresSelection: z.boolean(),
  hasSavedToken: z.boolean(),
  databaseId: z.string().nullable(),
  databaseTitle: z.string().nullable(),
  dataSourceId: z.string().nullable(),
  dataSourceName: z.string().nullable(),
  dataSources: z.array(notionDataSourceRefSchema),
  detectedColumns: z.array(z.string()),
  autoSync: z.boolean(),
});

export type NotionJournalStatus = z.infer<typeof notionStatusSchema>;

const notionPullResponseSchema = z.object({
  trades: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      instrument: z.enum(['stock', 'fno', 'crypto', 'other']),
      symbol: z.string(),
      side: z.enum(['buy', 'sell']),
      quantity: z.number(),
      entryPricePaise: z.number(),
      exitPricePaise: z.number(),
      chargesPaise: z.number(),
      realizedPnlPaise: z.number(),
      tag: z.enum(['intraday', 'swing', 'long_term']),
      notes: z.string().optional(),
      createdAt: z.string(),
    })
  ),
  skippedCount: z.number(),
});

const notionPushResponseSchema = z.object({
  created: z.array(
    z.object({
      localId: z.string(),
      notionPageId: z.string(),
    })
  ),
});

const syncPullResponseSchema = z.object({
  hasSnapshot: z.boolean(),
  snapshot: z.unknown().nullable(),
  syncedAt: z.string().nullable(),
});

const syncPushResponseSchema = z.object({
  syncedAt: z.string().min(1),
  version: z.number(),
});

const metalsQuoteSchema = z.object({
  status: z.enum(['live', 'unconfigured', 'error']),
  gold24kPer10gInr: z.number().nullable(),
  gold22kPer10gInr: z.number().nullable(),
  silverPerKgInr: z.number().nullable(),
  asOfIso: z.string(),
  disclaimer: z.string(),
  message: z.string().optional(),
});

const indicesQuoteSchema = z.object({
  status: z.enum(['live', 'unconfigured', 'error']),
  items: z.array(
    z.object({
      symbol: z.string(),
      name: z.string(),
      price: z.number(),
      change: z.number(),
      percentChange: z.number(),
    })
  ),
  asOfIso: z.string(),
  disclaimer: z.string(),
  message: z.string().optional(),
});

export type MetalsQuoteResponse = z.infer<typeof metalsQuoteSchema>;
export type IndicesQuoteResponse = z.infer<typeof indicesQuoteSchema>;

export type BackendResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; statusCode?: number };

function cleanBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

export function isSafeApiUrl(rawUrl: string): boolean {
  const clean = cleanBaseUrl(rawUrl);
  if (!clean) return false;
  if (/^https:\/\//i.test(clean)) return true;
  const isLocalDev =
    typeof __DEV__ !== 'undefined'
      ? __DEV__
      : process.env.NODE_ENV !== 'production';
  return (
    isLocalDev && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(clean)
  );
}

async function requestJson<T>(params: {
  baseUrl: string;
  path: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  token?: string;
  body?: unknown;
  schema: z.ZodType<T>;
}): Promise<BackendResult<T>> {
  const base = cleanBaseUrl(params.baseUrl);
  if (!base) {
    return {
      ok: false,
      error: 'Backend server URL is not configured yet.',
    };
  }
  if (!isSafeApiUrl(base)) {
    return {
      ok: false,
      error: 'HTTPS is required for cloud sync connections.',
    };
  }

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      API_CONFIG.backendTimeoutMs
    );

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      };
      if (params.token) {
        headers.Authorization = `Bearer ${params.token}`;
      }

      const resp = await fetch(`${base}${params.path}`, {
        method: params.method ?? 'GET',
        headers,
        body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
        signal: controller.signal,
      });
      clearTimeout(timer);

      // Render free tier can briefly return 502/503 while waking up
      if (
        attempt < maxAttempts &&
        (resp.status === 502 || resp.status === 503 || resp.status === 504)
      ) {
        await new Promise((r) => setTimeout(r, 2_000));
        continue;
      }

      const json: unknown = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const errObj =
          typeof json === 'object' && json !== null && 'error' in json
            ? String((json as { error: unknown }).error)
            : `Request failed (HTTP ${resp.status})`;
        return { ok: false, error: errObj, statusCode: resp.status };
      }

      const parsed = params.schema.safeParse(json);
      if (!parsed.success) {
        return { ok: false, error: 'Unexpected response format from server.' };
      }
      return { ok: true, data: parsed.data };
    } catch (err) {
      clearTimeout(timer);
      const isAbort =
        err instanceof Error &&
        (err.name === 'AbortError' || err.message.toLowerCase().includes('abort'));

      if (attempt < maxAttempts && !isAbort) {
        await new Promise((r) => setTimeout(r, 2_000));
        continue;
      }

      return {
        ok: false,
        error: isAbort
          ? 'Server took too long to wake up. Please tap again in a moment.'
          : 'Cannot reach cloud sync server right now. Check your internet connection.',
      };
    }
  }

  return {
    ok: false,
    error: 'Cannot reach cloud sync server right now. Check your internet connection.',
  };
}

export async function registerWithEmail(params: {
  baseUrl: string;
  name: string;
  email: string;
  password: string;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/auth/register',
    method: 'POST',
    body: {
      name: params.name,
      email: params.email,
      password: params.password,
    },
    schema: authResponseSchema,
  });
}

export async function loginWithEmail(params: {
  baseUrl: string;
  email: string;
  password: string;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/auth/login',
    method: 'POST',
    body: {
      email: params.email,
      password: params.password,
    },
    schema: authResponseSchema,
  });
}

export async function loginWithGoogleIdToken(params: {
  baseUrl: string;
  idToken: string;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/auth/google',
    method: 'POST',
    body: { idToken: params.idToken },
    schema: authResponseSchema,
  });
}

export async function fetchCurrentUser(params: {
  baseUrl: string;
  token: string;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/auth/me',
    method: 'GET',
    token: params.token,
    schema: meResponseSchema,
  });
}

export async function pullCloudSnapshot(params: {
  baseUrl: string;
  token: string;
}): Promise<
  BackendResult<{
    hasSnapshot: boolean;
    snapshot: AppDataSnapshot | null;
    syncedAt: string | null;
  }>
> {
  const res = await requestJson({
    baseUrl: params.baseUrl,
    path: '/api/sync/snapshot',
    method: 'GET',
    token: params.token,
    schema: syncPullResponseSchema,
  });
  if (!res.ok) return res;

  if (!res.data.hasSnapshot || !res.data.snapshot) {
    return {
      ok: true,
      data: { hasSnapshot: false, snapshot: null, syncedAt: null },
    };
  }

  const validated = parseAndValidateBackupJson(
    JSON.stringify(res.data.snapshot)
  );
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  return {
    ok: true,
    data: {
      hasSnapshot: true,
      snapshot: validated.snapshot,
      syncedAt: res.data.syncedAt,
    },
  };
}

export async function pushCloudSnapshot(params: {
  baseUrl: string;
  token: string;
  snapshot: AppDataSnapshot;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/sync/snapshot',
    method: 'PUT',
    token: params.token,
    body: params.snapshot,
    schema: syncPushResponseSchema,
  });
}

export async function changeAccountPassword(params: {
  baseUrl: string;
  token: string;
  currentPassword: string;
  newPassword: string;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/auth/change-password',
    method: 'POST',
    token: params.token,
    body: {
      currentPassword: params.currentPassword,
      newPassword: params.newPassword,
    },
    schema: simpleOkSchema,
  });
}

export async function deleteCloudAccount(params: {
  baseUrl: string;
  token: string;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/auth/account',
    method: 'DELETE',
    token: params.token,
    schema: simpleOkSchema,
  });
}

export async function fetchNotionStatus(params: {
  baseUrl: string;
  token: string;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/notion/status',
    method: 'GET',
    token: params.token,
    schema: notionStatusSchema,
  });
}

export async function connectNotionJournal(params: {
  baseUrl: string;
  token: string;
  notionToken?: string;
  databaseId: string;
  dataSourceId?: string;
  autoSync?: boolean;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/notion/connect',
    method: 'POST',
    token: params.token,
    body: {
      ...(params.notionToken ? { token: params.notionToken } : {}),
      databaseId: params.databaseId,
      ...(params.dataSourceId ? { dataSourceId: params.dataSourceId } : {}),
      ...(params.autoSync !== undefined ? { autoSync: params.autoSync } : {}),
    },
    schema: notionStatusSchema,
  });
}

export async function selectNotionDataSource(params: {
  baseUrl: string;
  token: string;
  dataSourceId: string;
  autoSync?: boolean;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/notion/select-data-source',
    method: 'POST',
    token: params.token,
    body: {
      dataSourceId: params.dataSourceId,
      ...(params.autoSync !== undefined ? { autoSync: params.autoSync } : {}),
    },
    schema: notionStatusSchema,
  });
}

export async function updateNotionPreferences(params: {
  baseUrl: string;
  token: string;
  autoSync: boolean;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/notion/preferences',
    method: 'PATCH',
    token: params.token,
    body: { autoSync: params.autoSync },
    schema: notionStatusSchema,
  });
}

export async function pullTradesFromNotionBackend(params: {
  baseUrl: string;
  token: string;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/notion/pull',
    method: 'POST',
    token: params.token,
    schema: notionPullResponseSchema,
  });
}

export async function pushTradesToNotionBackend(params: {
  baseUrl: string;
  token: string;
  trades: TradeEntry[];
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/notion/push',
    method: 'POST',
    token: params.token,
    body: { trades: params.trades },
    schema: notionPushResponseSchema,
  });
}

export async function disconnectNotionJournal(params: {
  baseUrl: string;
  token: string;
}) {
  return requestJson({
    baseUrl: params.baseUrl,
    path: '/api/notion/disconnect',
    method: 'DELETE',
    token: params.token,
    schema: simpleOkSchema,
  });
}

export async function fetchBackendMetals(baseUrl: string) {
  return requestJson({
    baseUrl,
    path: '/api/market/metals',
    method: 'GET',
    schema: metalsQuoteSchema,
  });
}

export async function fetchBackendIndices(
  baseUrl: string,
  symbols?: string
) {
  const qs = symbols ? `?symbols=${encodeURIComponent(symbols)}` : '';
  return requestJson({
    baseUrl,
    path: `/api/market/indices${qs}`,
    method: 'GET',
    schema: indicesQuoteSchema,
  });
}
