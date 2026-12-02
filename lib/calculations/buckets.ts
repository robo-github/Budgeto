import {
  BUCKET_LIMIT_THRESHOLD,
  BUCKET_WARNING_THRESHOLD,
} from '@/lib/constants';
import { toMonthKey } from '@/lib/formatters';
import {
  Bucket,
  BucketTransfer,
  BucketType,
  Expense,
  IncomeEntry,
} from '@/types';

export type BucketWarningLevel =
  | 'ok'
  | 'warning_80'
  | 'limit_100'
  | 'overspent';

export interface BucketSummary {
  bucketId: string;
  type: BucketType;
  name: string;
  color: string;
  icon: string;
  allocatedPaise: number;
  spentPaise: number;
  remainingPaise: number;
  usageRatio: number;
  warningLevel: BucketWarningLevel;
}

export interface BucketMonthlyTrendPoint {
  monthKey: string;
  label: string;
  allocatedPaise: number;
  spentPaise: number;
}

/**
 * Determines the warning state for a bucket based on allocated vs spent paise.
 */
export function getBucketWarningLevel(
  allocatedPaise: number,
  spentPaise: number
): BucketWarningLevel {
  if (spentPaise > allocatedPaise) {
    return 'overspent';
  }
  if (allocatedPaise <= 0) {
    return 'ok';
  }
  const ratio = spentPaise / allocatedPaise;
  if (ratio >= BUCKET_LIMIT_THRESHOLD) {
    return 'limit_100';
  }
  if (ratio >= BUCKET_WARNING_THRESHOLD) {
    return 'warning_80';
  }
  return 'ok';
}

function getSnapshotAmountForBucket(
  type: BucketType,
  income: IncomeEntry
): number {
  switch (type) {
    case 'emis':
      return income.splitSnapshot.emisPaise ?? 0;
    case 'needs':
      return income.splitSnapshot.needsPaise ?? 0;
    case 'wants':
      return income.splitSnapshot.wantsPaise ?? 0;
    case 'savings':
      return income.splitSnapshot.savingsPaise ?? 0;
    case 'trading':
      return income.splitSnapshot.tradingPaise ?? 0;
  }
}

/**
 * Computes allocated, spent, remaining, and warning state for each bucket in a given month.
 */
export function computeMonthBucketSummaries(params: {
  buckets: Bucket[];
  incomes: IncomeEntry[];
  expenses: Expense[];
  transfers: BucketTransfer[];
  monthKey: string;
}): BucketSummary[] {
  const { buckets, incomes, expenses, transfers, monthKey } = params;

  const monthIncomes = incomes.filter((i) => toMonthKey(i.date) === monthKey);
  const monthExpenses = expenses.filter((e) => toMonthKey(e.date) === monthKey);
  const monthTransfers = transfers.filter((t) => t.monthKey === monthKey);

  const spentByBucket = new Map<string, number>();
  for (const exp of monthExpenses) {
    spentByBucket.set(
      exp.bucketId,
      (spentByBucket.get(exp.bucketId) ?? 0) + exp.amountPaise
    );
  }

  const netTransfersByBucket = new Map<string, number>();
  for (const tr of monthTransfers) {
    netTransfersByBucket.set(
      tr.fromBucketId,
      (netTransfersByBucket.get(tr.fromBucketId) ?? 0) - tr.amountPaise
    );
    netTransfersByBucket.set(
      tr.toBucketId,
      (netTransfersByBucket.get(tr.toBucketId) ?? 0) + tr.amountPaise
    );
  }

  return buckets.map((bucket) => {
    const incomeAllocated = monthIncomes.reduce(
      (sum, inc) => sum + getSnapshotAmountForBucket(bucket.type, inc),
      0
    );
    const transferDelta = netTransfersByBucket.get(bucket.id) ?? 0;
    const allocatedPaise = Math.max(0, incomeAllocated + transferDelta);
    const spentPaise = spentByBucket.get(bucket.id) ?? 0;
    const remainingPaise = allocatedPaise - spentPaise;
    const usageRatio = allocatedPaise > 0 ? spentPaise / allocatedPaise : 0;

    return {
      bucketId: bucket.id,
      type: bucket.type,
      name: bucket.name,
      color: bucket.color,
      icon: bucket.icon,
      allocatedPaise,
      spentPaise,
      remainingPaise,
      usageRatio,
      warningLevel: getBucketWarningLevel(allocatedPaise, spentPaise),
    };
  });
}

/**
 * Section 12.1 guard: Money earmarked for EMIs or Needs requires a red confirmation
 * sheet before being moved into Trading Capital.
 */
export function requiresTradingTransferWarning(
  fromType: BucketType,
  toType: BucketType
): boolean {
  return (
    toType === 'trading' && (fromType === 'emis' || fromType === 'needs')
  );
}

/**
 * Checks whether adding funds to Trading Capital would exceed the monthly cap.
 */
export function exceedsTradingCap(
  currentTradingAllocatedPaise: number,
  incomingPaise: number,
  monthlyTradingCapPaise: number
): boolean {
  if (monthlyTradingCapPaise <= 0) {
    return false;
  }
  return currentTradingAllocatedPaise + incomingPaise > monthlyTradingCapPaise;
}

/**
 * Builds an N-month allocated vs spent trend for a single bucket.
 */
export function computeBucketMonthlyTrend(params: {
  bucket: Bucket;
  incomes: IncomeEntry[];
  expenses: Expense[];
  transfers: BucketTransfer[];
  monthsCount?: number;
  referenceDate?: Date;
}): BucketMonthlyTrendPoint[] {
  const {
    bucket,
    incomes,
    expenses,
    transfers,
    monthsCount = 6,
    referenceDate = new Date(),
  } = params;

  const points: BucketMonthlyTrendPoint[] = [];

  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const d = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth() - i,
      1
    );
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const monthKey = `${year}-${month}`;
    const label = d.toLocaleDateString('en-IN', { month: 'short' });

    const incomeAlloc = incomes
      .filter((inc) => toMonthKey(inc.date) === monthKey)
      .reduce(
        (sum, inc) => sum + getSnapshotAmountForBucket(bucket.type, inc),
        0
      );

    const transferDelta = transfers
      .filter((t) => t.monthKey === monthKey)
      .reduce((delta, t) => {
        if (t.toBucketId === bucket.id) return delta + t.amountPaise;
        if (t.fromBucketId === bucket.id) return delta - t.amountPaise;
        return delta;
      }, 0);

    const spentPaise = expenses
      .filter(
        (e) => e.bucketId === bucket.id && toMonthKey(e.date) === monthKey
      )
      .reduce((sum, e) => sum + e.amountPaise, 0);

    points.push({
      monthKey,
      label,
      allocatedPaise: Math.max(0, incomeAlloc + transferDelta),
      spentPaise,
    });
  }

  return points;
}

