import AsyncStorage from '@react-native-async-storage/async-storage';
import { z } from 'zod';

const CACHE_PREFIX = 'budgeto.apiCache.v1:';

export interface CachedApiEnvelope<T> {
  data: T;
  fetchedAtIso: string;
  ttlMs: number;
}

function envelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    data: dataSchema,
    fetchedAtIso: z.string().min(1),
    ttlMs: z.number().positive(),
  });
}

export function isCacheEntryFresh(
  fetchedAtIso: string,
  ttlMs: number,
  nowMs: number = Date.now()
): boolean {
  const fetchedMs = Date.parse(fetchedAtIso);
  if (!Number.isFinite(fetchedMs)) return false;
  return nowMs - fetchedMs < ttlMs;
}

export async function readApiCache<T>(
  key: string,
  dataSchema: z.ZodType<T>
): Promise<CachedApiEnvelope<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsedJson: unknown = JSON.parse(raw);
    const result = envelopeSchema(dataSchema).safeParse(parsedJson);
    if (!result.success) return null;
    return result.data as CachedApiEnvelope<T>;
  } catch {
    return null;
  }
}

export async function writeApiCache<T>(
  key: string,
  data: T,
  ttlMs: number,
  nowIso: string = new Date().toISOString()
): Promise<CachedApiEnvelope<T>> {
  const envelope: CachedApiEnvelope<T> = {
    data,
    fetchedAtIso: nowIso,
    ttlMs,
  };
  try {
    await AsyncStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(envelope));
  } catch {
    // Graceful no-op if device storage quota or availability fails
  }
  return envelope;
}

export function formatUpdatedAgo(
  isoString: string,
  nowMs: number = Date.now()
): string {
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return 'Unknown';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d ago`;
}

