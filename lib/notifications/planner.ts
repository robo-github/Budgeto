import { getClampedDayInMonth } from '@/lib/calculations';
import { formatCurrency } from '@/lib/formatters';
import {
  Holding,
  IncomeStream,
  Loan,
  RecurringExpense,
  UserSettings,
} from '@/types';

export interface ScheduledReminderItem {
  id: string;
  triggerDate: Date;
  title: string;
  body: string;
  route: string;
}

const DEFAULT_MAX_NOTIFICATIONS = 45;
const DEFAULT_WINDOW_DAYS = 40;

function makeAtHour(
  baseDate: Date,
  addDays: number,
  hour: number,
  minute: number
): Date {
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + addDays,
    hour,
    minute,
    0,
    0
  );
}

/**
 * Pure rolling 40-day local notification planner capped at <=45 items
 * (well under iOS's 64 pending notification limit).
 */
export function buildScheduledReminderPlan(params: {
  settings: UserSettings;
  loans: Loan[];
  incomeStreams: IncomeStream[];
  holdings: Holding[];
  recurringExpenses?: RecurringExpense[];
  now?: Date;
  windowDays?: number;
  maxCount?: number;
}): ScheduledReminderItem[] {
  const {
    settings,
    loans,
    incomeStreams,
    holdings,
    recurringExpenses = [],
    now = new Date(),
    windowDays = DEFAULT_WINDOW_DAYS,
    maxCount = DEFAULT_MAX_NOTIFICATIONS,
  } = params;

  const items: ScheduledReminderItem[] = [];
  const seenIds = new Set<string>();
  const pushUnique = (item: ScheduledReminderItem) => {
    if (seenIds.has(item.id)) return;
    seenIds.add(item.id);
    items.push(item);
  };
  const endWindowMs = now.getTime() + windowDays * 24 * 60 * 60 * 1000;

  if (settings.notifications.billReminder) {
    for (let monthOffset = 0; monthOffset <= 2; monthOffset++) {
      const refMonth = new Date(
        now.getFullYear(),
        now.getMonth() + monthOffset,
        1
      );
      const y = refMonth.getFullYear();
      const m = refMonth.getMonth();
      const monthKey = `${y}-${String(m + 1).padStart(2, '0')}`;

      for (const loan of loans) {
        if (loan.outstandingPaise <= 0) continue;
        if (loan.lastPaidMonth === monthKey) continue;
        if (loan.cadence === 'yearly' && loan.dueMonth) {
          continue;
        }
        const isCard = loan.type === 'credit_card';
        const kindLabel = isCard ? 'Credit card' : 'EMI';
        const amountPaise = isCard
          ? loan.emiPaise > 0
            ? Math.min(loan.outstandingPaise, loan.emiPaise)
            : loan.outstandingPaise
          : loan.emiPaise;
        const cardExtra =
          isCard && amountPaise < loan.outstandingPaise
            ? ` (${formatCurrency(loan.outstandingPaise)} total due)`
            : '';
        const clampedDay = getClampedDayInMonth(y, m, loan.dueDay);

        const threeDaysBefore = new Date(y, m, clampedDay - 3, 9, 30, 0);
        if (
          threeDaysBefore.getTime() > now.getTime() &&
          threeDaysBefore.getTime() <= endWindowMs
        ) {
          pushUnique({
            id: `loan-pre3-${loan.id}-${y}-${m}`,
            triggerDate: threeDaysBefore,
            title: `${kindLabel} due in 3 days: ${loan.name}`,
            body: `${formatCurrency(amountPaise)}${cardExtra} due in 3 days. Keep your ${
              isCard ? 'repayment' : 'EMI bucket'
            } ready.`,
            route: `/loan/${loan.id}`,
          });
        }

        const oneDayBefore = new Date(y, m, clampedDay - 1, 9, 30, 0);
        if (
          oneDayBefore.getTime() > now.getTime() &&
          oneDayBefore.getTime() <= endWindowMs
        ) {
          pushUnique({
            id: `loan-pre1-${loan.id}-${y}-${m}`,
            triggerDate: oneDayBefore,
            title: `${kindLabel} due tomorrow: ${loan.name}`,
            body: `${formatCurrency(amountPaise)}${cardExtra} due tomorrow. Keep your ${
              isCard ? 'card repayment' : 'EMI bucket'
            } funded.`,
            route: `/loan/${loan.id}`,
          });
        }

        const dueDayMorning = new Date(y, m, clampedDay, 9, 0, 0);
        if (
          dueDayMorning.getTime() > now.getTime() &&
          dueDayMorning.getTime() <= endWindowMs
        ) {
          pushUnique({
            id: `loan-due-${loan.id}-${y}-${m}`,
            triggerDate: dueDayMorning,
            title: `${kindLabel} due today: ${loan.name}`,
            body: `Record ${formatCurrency(amountPaise)} ${
              isCard ? 'repayment & repay date' : 'paid in 1 tap'
            } once settled.`,
            route: `/loan/${loan.id}`,
          });
        }
      }

      for (const stream of incomeStreams) {
        if (
          !stream.active ||
          (stream.type !== 'salary' && stream.type !== 'rental') ||
          !stream.creditDayOfMonth
        ) {
          continue;
        }
        const day = getClampedDayInMonth(y, m, stream.creditDayOfMonth);
        const creditAt = new Date(y, m, day, 10, 30, 0);
        if (
          creditAt.getTime() > now.getTime() &&
          creditAt.getTime() <= endWindowMs
        ) {
          pushUnique({
            id: `salary-${stream.id}-${y}-${m}`,
            triggerDate: creditAt,
            title: `Did ${stream.name} arrive?`,
            body: `Confirm ${formatCurrency(stream.defaultAmountPaise)} in 1 tap to split into your buckets.`,
            route: '/(tabs)',
          });
        }
      }

      for (const h of holdings) {
        if (h.cadence === 'daily' || !h.sipDayOfMonth) continue;
        const sipDay = getClampedDayInMonth(y, m, h.sipDayOfMonth);
        const amtPrefix = h.installmentPaise
          ? `${formatCurrency(h.installmentPaise)} `
          : '';
        const accountSuffix = h.accountName ? ` via ${h.accountName}` : '';

        const threeDaysBefore = new Date(y, m, sipDay - 3, 9, 30, 0);
        if (
          threeDaysBefore.getTime() > now.getTime() &&
          threeDaysBefore.getTime() <= endWindowMs
        ) {
          pushUnique({
            id: `sip-pre3-${h.id}-${y}-${m}`,
            triggerDate: threeDaysBefore,
            title: `SIP due in 3 days: ${h.name}`,
            body: `${amtPrefix}monthly SIP due in 3 days (day ${sipDay})${accountSuffix}.`,
            route: '/trading?tab=portfolio',
          });
        }

        const oneDayBefore = new Date(y, m, sipDay - 1, 9, 30, 0);
        if (
          oneDayBefore.getTime() > now.getTime() &&
          oneDayBefore.getTime() <= endWindowMs
        ) {
          pushUnique({
            id: `sip-pre1-${h.id}-${y}-${m}`,
            triggerDate: oneDayBefore,
            title: `SIP due tomorrow: ${h.name}`,
            body: `${amtPrefix}monthly SIP due tomorrow (day ${sipDay})${accountSuffix}.`,
            route: '/trading?tab=portfolio',
          });
        }

        const sipAt = new Date(y, m, sipDay, 9, 15, 0);
        if (sipAt.getTime() > now.getTime() && sipAt.getTime() <= endWindowMs) {
          pushUnique({
            id: `sip-${h.id}-${y}-${m}`,
            triggerDate: sipAt,
            title: `SIP reminder: ${h.name}`,
            body: `${amtPrefix}scheduled SIP today (day ${sipDay})${accountSuffix}. Tap to review or log in Portfolio.`,
            route: '/trading?tab=portfolio',
          });
        }
      }

      for (const rule of recurringExpenses) {
        if (!rule.active || !rule.dayOfMonth) continue;
        const billDay = getClampedDayInMonth(y, m, rule.dayOfMonth);
        const amtLabel = formatCurrency(rule.template.amountPaise);

        const threeDaysBefore = new Date(y, m, billDay - 3, 9, 30, 0);
        if (
          threeDaysBefore.getTime() > now.getTime() &&
          threeDaysBefore.getTime() <= endWindowMs
        ) {
          pushUnique({
            id: `bill-pre3-${rule.id}-${y}-${m}`,
            triggerDate: threeDaysBefore,
            title: `Bill due in 3 days: ${rule.template.name}`,
            body: `${amtLabel} recurring bill due in 3 days.`,
            route: '/(tabs)/budget',
          });
        }

        const oneDayBefore = new Date(y, m, billDay - 1, 9, 30, 0);
        if (
          oneDayBefore.getTime() > now.getTime() &&
          oneDayBefore.getTime() <= endWindowMs
        ) {
          pushUnique({
            id: `bill-pre1-${rule.id}-${y}-${m}`,
            triggerDate: oneDayBefore,
            title: `Bill due tomorrow: ${rule.template.name}`,
            body: `${amtLabel} recurring bill due tomorrow.`,
            route: '/(tabs)/budget',
          });
        }

        const dueAt = new Date(y, m, billDay, 9, 0, 0);
        if (dueAt.getTime() > now.getTime() && dueAt.getTime() <= endWindowMs) {
          pushUnique({
            id: `bill-due-${rule.id}-${y}-${m}`,
            triggerDate: dueAt,
            title: `Bill due today: ${rule.template.name}`,
            body: `${amtLabel} recurring bill due today.`,
            route: '/(tabs)/budget',
          });
        }
      }
    }

    // Daily Invest Plan rolling reminders (up to 14 days so monthly due alerts stay well within cap)
    const dailyInvestHorizonDays = Math.min(windowDays, 14);
    for (const h of holdings) {
      if (h.cadence !== 'daily') continue;
      for (let dayOffset = 0; dayOffset <= dailyInvestHorizonDays; dayOffset++) {
        const candidate = makeAtHour(now, dayOffset, 8, 45);
        if (
          candidate.getTime() > now.getTime() &&
          candidate.getTime() <= endWindowMs
        ) {
          pushUnique({
            id: `daily-invest-${h.id}-${dayOffset}`,
            triggerDate: candidate,
            title: `Daily invest plan: ${h.name}`,
            body: `${
              h.installmentPaise
                ? `${formatCurrency(h.installmentPaise)} daily plan`
                : 'Daily investment'
            }${h.accountName ? ` via ${h.accountName}` : ''}. Tap to log today's contribution.`,
            route: '/trading?tab=portfolio',
          });
        }
      }
    }

    // Yearly loan/EMI schedules (checks this year and next year on exact dueMonth & dueDay)
    const yearlyHorizonMs =
      now.getTime() + Math.max(windowDays, 366) * 24 * 60 * 60 * 1000;
    for (const loan of loans) {
      if (
        loan.outstandingPaise <= 0 ||
        loan.cadence !== 'yearly' ||
        !loan.dueMonth ||
        loan.dueMonth < 1 ||
        loan.dueMonth > 12
      ) {
        continue;
      }
      const dueMonth0 = loan.dueMonth - 1;
      for (let yearOffset = 0; yearOffset <= 1; yearOffset++) {
        const y = now.getFullYear() + yearOffset;
        const clampedDay = getClampedDayInMonth(y, dueMonth0, loan.dueDay);

        const threeDaysBefore = new Date(y, dueMonth0, clampedDay - 3, 9, 30, 0);
        if (
          threeDaysBefore.getTime() > now.getTime() &&
          threeDaysBefore.getTime() <= yearlyHorizonMs
        ) {
          pushUnique({
            id: `loan-yearly-pre3-${loan.id}-${y}`,
            triggerDate: threeDaysBefore,
            title: `Yearly EMI due in 3 days: ${loan.name}`,
            body: `${formatCurrency(loan.emiPaise)} due on ${clampedDay}/${loan.dueMonth}. Keep your EMI bucket ready.`,
            route: `/loan/${loan.id}`,
          });
        }

        const oneDayBefore = new Date(y, dueMonth0, clampedDay - 1, 9, 30, 0);
        if (
          oneDayBefore.getTime() > now.getTime() &&
          oneDayBefore.getTime() <= yearlyHorizonMs
        ) {
          pushUnique({
            id: `loan-yearly-pre1-${loan.id}-${y}`,
            triggerDate: oneDayBefore,
            title: `Yearly EMI due tomorrow: ${loan.name}`,
            body: `${formatCurrency(loan.emiPaise)} due tomorrow (${clampedDay}/${loan.dueMonth}). Keep your EMI bucket ready.`,
            route: `/loan/${loan.id}`,
          });
        }

        const dueDayMorning = new Date(y, dueMonth0, clampedDay, 9, 0, 0);
        if (
          dueDayMorning.getTime() > now.getTime() &&
          dueDayMorning.getTime() <= yearlyHorizonMs
        ) {
          pushUnique({
            id: `loan-yearly-due-${loan.id}-${y}`,
            triggerDate: dueDayMorning,
            title: `Yearly EMI due today: ${loan.name}`,
            body: `Mark ${formatCurrency(loan.emiPaise)} paid in 1 tap once debited.`,
            route: `/loan/${loan.id}`,
          });
        }
      }
    }
  }

  if (settings.notifications.weeklySummary) {
    for (let dayOffset = 0; dayOffset <= windowDays; dayOffset++) {
      const candidate = makeAtHour(now, dayOffset, 19, 0);
      if (
        candidate.getDay() === 0 &&
        candidate.getTime() > now.getTime() &&
        candidate.getTime() <= endWindowMs
      ) {
        items.push({
          id: `weekly-${dayOffset}`,
          triggerDate: candidate,
          title: 'Weekly Money Check-In',
          body: 'Review this week’s spending, bucket headroom, and goal pace.',
          route: '/(tabs)/insights',
        });
      }
    }
  }

  if (settings.notifications.dailyReminder) {
    for (let dayOffset = 0; dayOffset <= windowDays; dayOffset++) {
      const candidate = makeAtHour(now, dayOffset, 20, 30);
      if (
        candidate.getTime() > now.getTime() &&
        candidate.getTime() <= endWindowMs
      ) {
        items.push({
          id: `daily-${dayOffset}`,
          triggerDate: candidate,
          title: 'Evening expense check-in',
          body: "Log today's spends in under 5 seconds to keep buckets accurate.",
          route: '/(tabs)',
        });
      }
    }
  }

  return items
    .sort((a, b) => a.triggerDate.getTime() - b.triggerDate.getTime())
    .slice(0, maxCount);
}

