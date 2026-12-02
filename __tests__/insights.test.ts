import {
  buildMonthlyTrendSeries,
  buildTransactionsCsv,
  computeCategoryBreakdown,
  generateSmartInsights,
} from '@/lib/calculations';
import { createDefaultSettings } from '@/repositories/seed';
import { Bucket, Category, Expense, Goal, IncomeEntry, Loan } from '@/types';

describe('Insights analytics, smart tips & CSV builder', () => {
  const buckets: Bucket[] = [
    { id: 'bucket-needs', type: 'needs', name: 'Needs', color: '#383BFF', icon: 'home', ratio: 50 },
    { id: 'bucket-wants', type: 'wants', name: 'Wants', color: '#F59E0B', icon: 'sparkles', ratio: 30 },
    { id: 'bucket-savings', type: 'savings', name: 'Savings', color: '#10B981', icon: 'piggy-bank', ratio: 20 },
  ];

  const categories: Category[] = [
    { id: 'cat-rent', bucketId: 'bucket-needs', name: 'Rent', icon: 'home', isCustom: false },
    { id: 'cat-dining', bucketId: 'bucket-wants', name: 'Dining', icon: 'coffee', isCustom: false },
  ];

  const incomes: IncomeEntry[] = [
    {
      id: 'i1',
      amountPaise: 1_500_000,
      source: 'salary',
      date: '2026-06-01',
      splitSnapshot: {
        emisPaise: 0,
        needsPaise: 750_000,
        wantsPaise: 450_000,
        savingsPaise: 300_000,
        emergencyFundPaise: 0,
        taxReservePaise: 0,
        tradingPaise: 0,
        ratio: { needs: 50, wants: 30, savings: 20 },
        mode: 'smart',
      },
      createdAt: '2026-06-01T00:00:00Z',
    },
  ];

  const expenses: Expense[] = [
    {
      id: 'e1',
      amountPaise: 500_000,
      bucketId: 'bucket-needs',
      categoryId: 'cat-rent',
      date: '2026-06-02',
      note: 'Room "Rent"',
      createdAt: '2026-06-02T00:00:00Z',
    },
    {
      id: 'e2',
      amountPaise: 200_000,
      bucketId: 'bucket-wants',
      categoryId: 'cat-dining',
      date: '2026-06-03',
      createdAt: '2026-06-03T00:00:00Z',
    },
    {
      id: 'e0',
      amountPaise: 100_000,
      bucketId: 'bucket-wants',
      categoryId: 'cat-dining',
      date: '2026-05-15',
      createdAt: '2026-05-15T00:00:00Z',
    },
  ];

  it('computes 6-month trend and category breakdown percentages', () => {
    const trend = buildMonthlyTrendSeries({
      incomes,
      expenses,
      anchorMonthKey: '2026-06',
      monthsCount: 6,
    });
    expect(trend).toHaveLength(6);
    const june = trend[5];
    expect(june?.monthKey).toBe('2026-06');
    expect(june?.incomePaise).toBe(1_500_000);
    expect(june?.expensePaise).toBe(700_000);
    expect(june?.savingsRatePercent).toBe(53);

    const breakdown = computeCategoryBreakdown({
      expenses,
      categories,
      monthKeys: ['2026-06'],
    });
    expect(breakdown[0]?.categoryName).toBe('Rent');
    expect(breakdown[0]?.percent).toBe(71);
    expect(breakdown[1]?.categoryName).toBe('Dining');
    expect(breakdown[1]?.percent).toBe(29);
  });

  it('generates rule-based spending comparison tips and valid CSV output', () => {
    const settings = createDefaultSettings();
    const goals: Goal[] = [
      {
        id: 'g1',
        name: 'Emergency Fund',
        icon: 'shield-check',
        targetPaise: 1_000_000,
        savedPaise: 400_000,
        deadline: '2027-01-01',
        priority: 'high',
        isEmergencyFund: true,
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];
    const loans: Loan[] = [];

    expect(settings.currency).toBe('INR');
    const tips = generateSmartInsights({
      incomes,
      expenses,
      buckets,
      categories,
      loans,
      goals,
      currentMonthKey: '2026-06',
    });

    expect(tips.some((t) => t.includes('Wants spending is up 100%'))).toBe(true);
    expect(tips.some((t) => t.includes('Emergency Fund is 40%'))).toBe(true);

    const csv = buildTransactionsCsv({ incomes, expenses, buckets, categories });
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Date,Type,Category,Bucket,Note,AmountINR');
    expect(csv).toContain('"Room ""Rent"""');
    expect(csv).toContain('15000.00');
  });
});

