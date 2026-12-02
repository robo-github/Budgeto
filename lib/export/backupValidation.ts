import { z } from 'zod';

import { normalizeSnapshot } from '@/repositories/seed';
import { AppDataSnapshot } from '@/types';

const backupEnvelopeSchema = z.object({
  version: z.number().int().positive(),
  exportedAt: z.string().min(1),
  settings: z.object({
    userName: z.string().min(1),
    currency: z.literal('INR'),
  }).passthrough(),
  buckets: z.array(z.unknown()),
  categories: z.array(z.unknown()),
  incomes: z.array(z.unknown()),
  expenses: z.array(z.unknown()),
});

export type BackupParseResult =
  | { ok: true; snapshot: AppDataSnapshot }
  | { ok: false; error: string };

export function parseAndValidateBackupJson(rawText: string): BackupParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Selected file is not valid JSON.' };
  }

  const checked = backupEnvelopeSchema.safeParse(parsed);
  if (!checked.success) {
    return {
      ok: false,
      error: 'This JSON file is missing required Budgeto backup fields.',
    };
  }

  try {
    const normalized = normalizeSnapshot(parsed as Partial<AppDataSnapshot>);
    return { ok: true, snapshot: normalized };
  } catch {
    return { ok: false, error: 'Could not normalize backup data safely.' };
  }
}

