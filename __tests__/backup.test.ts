import { parseAndValidateBackupJson } from '@/lib/export/backupValidation';
import { createDemoSnapshot } from '@/repositories/seed';

describe('JSON Backup validation & normalization', () => {
  it('accepts and normalizes a valid exported Budgeto snapshot', () => {
    const demo = createDemoSnapshot('dark');
    const serialized = JSON.stringify(demo);

    const result = parseAndValidateBackupJson(serialized);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.snapshot.settings.currency).toBe('INR');
      expect(result.snapshot.buckets.length).toBeGreaterThanOrEqual(5);
      expect(result.snapshot.incomes.length).toBe(demo.incomes.length);
      expect(result.snapshot.goals.length).toBe(demo.goals.length);
    }
  });

  it('rejects malformed JSON or unrelated files cleanly without crashing', () => {
    const badJson = parseAndValidateBackupJson('{not valid');
    expect(badJson.ok).toBe(false);

    const wrongShape = parseAndValidateBackupJson(
      JSON.stringify({ hello: 'world' })
    );
    expect(wrongShape.ok).toBe(false);
  });
});

