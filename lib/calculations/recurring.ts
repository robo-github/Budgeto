import { toISODateString, toMonthKey } from '@/lib/formatters';
import { Expense, RecurringExpense } from '@/types';

/**
 * Clamps a chosen day of month (1..31) to the actual number of days in the target month
 * (e.g., 31st in February becomes 28 or 29).
 */
export function getClampedDayInMonth(
  year: number,
  monthIndex0: number,
  desiredDay: number
): number {
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  return Math.max(1, Math.min(daysInMonth, Math.round(desiredDay)));
}

/**
 * Finds active recurring expense rules that are due on or before referenceDate
 * and have not yet been posted for referenceDate's month.
 */
export function findDueRecurringExpenses(
  recurringExpenses: RecurringExpense[],
  referenceDate: Date = new Date()
): {
  dueExpenses: Expense[];
  updatedRules: RecurringExpense[];
} {
  const year = referenceDate.getFullYear();
  const monthIndex = referenceDate.getMonth();
  const todayDay = referenceDate.getDate();
  const monthKey = toMonthKey(toISODateString(referenceDate));

  const dueExpenses: Expense[] = [];
  const updatedRules: RecurringExpense[] = recurringExpenses.map((rule) => {
    if (!rule.active || rule.lastPostedMonth === monthKey) {
      return rule;
    }

    const effectiveDay = getClampedDayInMonth(year, monthIndex, rule.dayOfMonth);
    if (todayDay < effectiveDay) {
      return rule;
    }

    const postDate = `${monthKey}-${String(effectiveDay).padStart(2, '0')}`;
    const expense: Expense = {
      id: `rec-exp-${rule.id}-${monthKey}`,
      amountPaise: rule.template.amountPaise,
      bucketId: rule.template.bucketId,
      categoryId: rule.template.categoryId,
      date: postDate,
      note: rule.template.note || rule.template.name,
      recurringId: rule.id,
      createdAt: new Date().toISOString(),
    };

    dueExpenses.push(expense);
    return {
      ...rule,
      lastPostedMonth: monthKey,
    };
  });

  return { dueExpenses, updatedRules };
}

