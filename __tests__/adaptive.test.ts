import {
  filterVisibleBucketSummaries,
  getVisibleQuickActions,
} from '@/lib/calculations/adaptive';
import { BucketSummary } from '@/lib/calculations/buckets';
import { createDefaultSettings } from '@/repositories/seed';
import { IncomeStream, Loan } from '@/types';

describe('Adaptive UI visibility for buckets and quick actions', () => {
  const baseSummaries: BucketSummary[] = [
    {
      bucketId: 'bucket-emis',
      type: 'emis',
      name: 'EMIs',
      color: '#6366F1',
      icon: 'credit-card',
      allocatedPaise: 0,
      spentPaise: 0,
      remainingPaise: 0,
      usageRatio: 0,
      warningLevel: 'ok',
    },
    {
      bucketId: 'bucket-needs',
      type: 'needs',
      name: 'Needs',
      color: '#3B82F6',
      icon: 'home',
      allocatedPaise: 750_000,
      spentPaise: 0,
      remainingPaise: 750_000,
      usageRatio: 0,
      warningLevel: 'ok',
    },
    {
      bucketId: 'bucket-wants',
      type: 'wants',
      name: 'Wants',
      color: '#F59E0B',
      icon: 'sparkles',
      allocatedPaise: 450_000,
      spentPaise: 0,
      remainingPaise: 450_000,
      usageRatio: 0,
      warningLevel: 'ok',
    },
    {
      bucketId: 'bucket-savings',
      type: 'savings',
      name: 'Savings & Investing',
      color: '#10B981',
      icon: 'piggy-bank',
      allocatedPaise: 300_000,
      spentPaise: 0,
      remainingPaise: 300_000,
      usageRatio: 0,
      warningLevel: 'ok',
    },
    {
      bucketId: 'bucket-trading',
      type: 'trading',
      name: 'Trading Capital',
      color: '#EC4899',
      icon: 'candlestick-chart',
      allocatedPaise: 0,
      spentPaise: 0,
      remainingPaise: 0,
      usageRatio: 0,
      warningLevel: 'ok',
    },
  ];

  test('hides delivery, trading, and EMI actions when user does not use them', () => {
    const settings = createDefaultSettings();
    expect(
      getVisibleQuickActions({ settings, incomeStreams: [], loans: [] })
    ).toEqual(['add_income', 'add_expense']);

    const visibleBuckets = filterVisibleBucketSummaries({
      summaries: baseSummaries,
      loans: [],
      settings,
    });
    expect(visibleBuckets.map((b) => b.type)).toEqual([
      'needs',
      'wants',
      'savings',
    ]);
  });

  test('shows gig, trading, and EMI actions dynamically when enabled or configured', () => {
    const settings = {
      ...createDefaultSettings(),
      enabledModules: { gigWork: true, trading: true },
    };
    const streams: IncomeStream[] = [
      {
        id: 's1',
        name: 'Swiggy',
        type: 'gig',
        defaultAmountPaise: 0,
        active: true,
      },
    ];
    const loans: Loan[] = [
      {
        id: 'l1',
        name: 'Home Loan',
        lender: 'SBI',
        type: 'home',
        principalPaise: 50_000_000,
        annualInterestRate: 8.5,
        tenureMonths: 120,
        emiPaise: 620_000,
        dueDay: 5,
        startDate: '2026-01-05',
        emisPaid: 2,
        outstandingPaise: 49_000_000,
      },
    ];

    expect(
      getVisibleQuickActions({ settings, incomeStreams: streams, loans })
    ).toEqual([
      'add_income',
      'add_expense',
      'add_gig',
      'add_trade',
      'pay_emi',
    ]);

    const visibleBuckets = filterVisibleBucketSummaries({
      summaries: baseSummaries,
      loans,
      settings,
    });
    expect(visibleBuckets.map((b) => b.type)).toEqual([
      'emis',
      'needs',
      'wants',
      'savings',
      'trading',
    ]);
  });
});

