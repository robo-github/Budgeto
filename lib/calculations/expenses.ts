import { formatDisplayDate, toISODateString, toMonthKey } from '@/lib/formatters';
import { Bucket, Category, Expense } from '@/types';

export type ExpenseDateRange = 'all' | 'this_month' | '7d' | '30d';

export interface ExpenseFilter {
  searchQuery?: string;
  bucketId?: string | null;
  categoryId?: string | null;
  dateRange?: ExpenseDateRange;
  onlyVehicleCosts?: boolean;
}

export type DayGroupedExpenseItem =
  | {
      type: 'header';
      id: string;
      date: string;
      label: string;
      totalPaise: number;
    }
  | {
      type: 'expense';
      id: string;
      expense: Expense;
    };

/**
 * Filters expenses by search query (note, category, bucket), bucket, category,
 * date range, and vehicle-cost flag.
 */
export function filterExpenses(
  expenses: Expense[],
  categories: Category[],
  buckets: Bucket[],
  filter: ExpenseFilter,
  referenceDate: Date = new Date()
): Expense[] {
  const query = filter.searchQuery?.trim().toLowerCase() ?? '';
  const catMap = new Map(categories.map((c) => [c.id, c.name.toLowerCase()]));
  const bucketMap = new Map(buckets.map((b) => [b.id, b.name.toLowerCase()]));

  const currentMonthKey = toMonthKey(toISODateString(referenceDate));
  let minIsoDate: string | null = null;

  if (filter.dateRange === '7d') {
    const d = new Date(referenceDate);
    d.setDate(referenceDate.getDate() - 6);
    minIsoDate = toISODateString(d);
  } else if (filter.dateRange === '30d') {
    const d = new Date(referenceDate);
    d.setDate(referenceDate.getDate() - 29);
    minIsoDate = toISODateString(d);
  }

  return expenses.filter((exp) => {
    if (filter.bucketId && exp.bucketId !== filter.bucketId) {
      return false;
    }
    if (filter.categoryId && exp.categoryId !== filter.categoryId) {
      return false;
    }
    if (filter.onlyVehicleCosts && !exp.isVehicleCost) {
      return false;
    }
    if (
      filter.dateRange === 'this_month' &&
      toMonthKey(exp.date) !== currentMonthKey
    ) {
      return false;
    }
    if (minIsoDate && exp.date < minIsoDate) {
      return false;
    }

    if (query) {
      const noteMatch = (exp.note ?? '').toLowerCase().includes(query);
      const catMatch = (catMap.get(exp.categoryId) ?? '').includes(query);
      const bucketMatch = (bucketMap.get(exp.bucketId) ?? '').includes(query);
      if (!noteMatch && !catMatch && !bucketMatch) {
        return false;
      }
    }

    return true;
  });
}

/**
 * Groups expenses by ISO date (newest first) into flat header + item rows for FlashList.
 */
export function groupExpensesByDay(
  expenses: Expense[],
  referenceDate: Date = new Date()
): DayGroupedExpenseItem[] {
  const sorted = [...expenses].sort((a, b) => {
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const byDate = new Map<string, Expense[]>();
  for (const exp of sorted) {
    const list = byDate.get(exp.date);
    if (list) {
      list.push(exp);
    } else {
      byDate.set(exp.date, [exp]);
    }
  }

  const rows: DayGroupedExpenseItem[] = [];
  for (const [date, items] of byDate.entries()) {
    const totalPaise = items.reduce((sum, e) => sum + e.amountPaise, 0);
    rows.push({
      type: 'header',
      id: `header-${date}`,
      date,
      label: formatDisplayDate(date, referenceDate),
      totalPaise,
    });
    for (const expense of items) {
      rows.push({
        type: 'expense',
        id: expense.id,
        expense,
      });
    }
  }

  return rows;
}

