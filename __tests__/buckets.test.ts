import {
  computeMonthBucketSummaries,
  exceedsTradingCap,
  getBucketWarningLevel,
  requiresTradingTransferWarning,
} from '@/lib/calculations/buckets';
import { calculateSmartSplit } from '@/lib/calculations/split';
import { DEFAULT_BUCKETS } from '@/lib/constants';
import { BucketTransfer, Expense, IncomeEntry } from '@/types';

describe('Bucket warning thresholds, balances, and trading guards', () => {
  test('computes warning levels at 80%, 100%, and overspent', () => {
    expect(getBucketWarningLevel(100_000, 79_000)).toBe('ok');
    expect(getBucketWarningLevel(100_000, 80_000)).toBe('warning_80');
    expect(getBucketWarningLevel(100_000, 100_000)).toBe('limit_100');
    expect(getBucketWarningLevel(100_000, 105_000)).toBe('overspent');
    expect(getBucketWarningLevel(0, 5_000)).toBe('overspent');
  });

  test('applies bucket transfers and expenses accurately per month', () => {
    const incomes: IncomeEntry[] = [
      {
        id: 'inc-1',
        amountPaise: 1_500_000,
        source: 'salary',
        date: '2026-12-01',
        splitSnapshot: calculateSmartSplit({
          amountPaise: 1_500_000,
          ratio: { needs: 50, wants: 30, savings: 20 },
        }),
        createdAt: '2026-12-01T09:00:00Z',
      },
    ];

    const expenses: Expense[] = [
      {
        id: 'exp-1',
        amountPaise: 600_000,
        bucketId: 'bucket-needs',
        categoryId: 'cat-rent',
        date: '2026-12-02',
        createdAt: '2026-12-02T10:00:00Z',
      },
    ];

    const transfers: BucketTransfer[] = [
      {
        id: 'tr-1',
        fromBucketId: 'bucket-wants',
        toBucketId: 'bucket-needs',
        amountPaise: 50_000,
        monthKey: '2026-12',
        date: '2026-12-03',
      },
    ];

    const summaries = computeMonthBucketSummaries({
      buckets: DEFAULT_BUCKETS,
      incomes,
      expenses,
      transfers,
      monthKey: '2026-12',
    });

    const needs = summaries.find((b) => b.type === 'needs')!;
    const wants = summaries.find((b) => b.type === 'wants')!;

    expect(needs.allocatedPaise).toBe(800_000);
    expect(needs.spentPaise).toBe(600_000);
    expect(needs.remainingPaise).toBe(200_000);
    expect(wants.allocatedPaise).toBe(400_000);
  });

  test('enforces trading transfer warning and cap rules', () => {
    expect(requiresTradingTransferWarning('emis', 'trading')).toBe(true);
    expect(requiresTradingTransferWarning('needs', 'trading')).toBe(true);
    expect(requiresTradingTransferWarning('wants', 'trading')).toBe(false);
    expect(requiresTradingTransferWarning('needs', 'wants')).toBe(false);

    expect(exceedsTradingCap(200_000, 150_000, 300_000)).toBe(true);
    expect(exceedsTradingCap(100_000, 150_000, 300_000)).toBe(false);
    expect(exceedsTradingCap(500_000, 100_000, 0)).toBe(false);
  });
});

