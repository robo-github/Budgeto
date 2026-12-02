import {
  filterExpenses,
  groupExpensesByDay,
} from '@/lib/calculations/expenses';
import {
  findDueRecurringExpenses,
  getClampedDayInMonth,
} from '@/lib/calculations/recurring';
import { DEFAULT_BUCKETS, DEFAULT_CATEGORIES } from '@/lib/constants';
import { Expense, RecurringExpense } from '@/types';

describe('Expense filtering, day grouping, and recurring auto-post logic', () => {
  const refDate = new Date('2026-12-10T10:00:00');
  const sampleExpenses: Expense[] = [
    {
      id: 'e1',
      amountPaise: 50_000,
      bucketId: 'bucket-needs',
      categoryId: 'cat-food',
      date: '2026-12-10',
      note: 'Lunch box groceries',
      createdAt: '2026-12-10T09:00:00Z',
    },
    {
      id: 'e2',
      amountPaise: 30_000,
      bucketId: 'bucket-needs',
      categoryId: 'cat-transport',
      date: '2026-12-09',
      note: 'Bike petrol',
      isVehicleCost: true,
      createdAt: '2026-12-09T18:00:00Z',
    },
    {
      id: 'e3',
      amountPaise: 120_000,
      bucketId: 'bucket-wants',
      categoryId: 'cat-shopping',
      date: '2026-11-20',
      note: 'Jacket',
      createdAt: '2026-11-20T12:00:00Z',
    },
  ];

  test('filters by search query, bucket, date range, and vehicle flag', () => {
    expect(
      filterExpenses(
        sampleExpenses,
        DEFAULT_CATEGORIES,
        DEFAULT_BUCKETS,
        { searchQuery: 'petrol' },
        refDate
      )
    ).toHaveLength(1);

    expect(
      filterExpenses(
        sampleExpenses,
        DEFAULT_CATEGORIES,
        DEFAULT_BUCKETS,
        { dateRange: '7d' },
        refDate
      )
    ).toHaveLength(2);

    expect(
      filterExpenses(
        sampleExpenses,
        DEFAULT_CATEGORIES,
        DEFAULT_BUCKETS,
        { onlyVehicleCosts: true },
        refDate
      )
    ).toHaveLength(1);

    expect(
      filterExpenses(
        sampleExpenses,
        DEFAULT_CATEGORIES,
        DEFAULT_BUCKETS,
        { bucketId: 'bucket-wants' },
        refDate
      )
    ).toHaveLength(1);
  });

  test('groups expenses by day newest first with daily totals', () => {
    const grouped = groupExpensesByDay(sampleExpenses, refDate);
    expect(grouped).toHaveLength(6); // 3 headers + 3 items
    expect(grouped[0]).toMatchObject({
      type: 'header',
      date: '2026-12-10',
      label: 'Today',
      totalPaise: 50_000,
    });
    expect(grouped[2]).toMatchObject({
      type: 'header',
      date: '2026-12-09',
      label: 'Yesterday',
      totalPaise: 30_000,
    });
  });

  test('clamps month-end recurring days for short months and leap years', () => {
    expect(getClampedDayInMonth(2026, 1, 31)).toBe(28); // Feb 2026 (non-leap)
    expect(getClampedDayInMonth(2024, 1, 31)).toBe(29); // Feb 2024 (leap)
    expect(getClampedDayInMonth(2026, 3, 31)).toBe(30); // Apr
  });

  test('auto-posts due recurring expenses once per month without duplicating', () => {
    const rules: RecurringExpense[] = [
      {
        id: 'rec-1',
        template: {
          name: 'Rent',
          amountPaise: 450_000,
          bucketId: 'bucket-needs',
          categoryId: 'cat-rent',
        },
        dayOfMonth: 5,
        active: true,
      },
      {
        id: 'rec-2',
        template: {
          name: 'OTT Subscription',
          amountPaise: 19_900,
          bucketId: 'bucket-wants',
          categoryId: 'cat-entertainment',
        },
        dayOfMonth: 25,
        active: true,
      },
      {
        id: 'rec-3',
        template: {
          name: 'Already Posted',
          amountPaise: 50_000,
          bucketId: 'bucket-needs',
          categoryId: 'cat-bills',
        },
        dayOfMonth: 2,
        active: true,
        lastPostedMonth: '2026-12',
      },
    ];

    const { dueExpenses, updatedRules } = findDueRecurringExpenses(
      rules,
      refDate
    );
    expect(dueExpenses).toHaveLength(1);
    expect(dueExpenses[0]!.date).toBe('2026-12-05');
    expect(dueExpenses[0]!.recurringId).toBe('rec-1');
    expect(updatedRules[0]!.lastPostedMonth).toBe('2026-12');

    // Second run in same month posts nothing
    const secondRun = findDueRecurringExpenses(updatedRules, refDate);
    expect(secondRun.dueExpenses).toHaveLength(0);
  });
});

