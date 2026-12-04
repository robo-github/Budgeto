import { getClampedDayInMonth } from '@/lib/calculations';
import { formatCurrency } from '@/lib/formatters';
import { Holding, IncomeStream, Loan, UserSettings } from '@/types';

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
  now?: Date;
  windowDays?: number;
  maxCount?: number;
}): ScheduledReminderItem[] {
  const {
    settings,
    loans,
    incomeStreams,
    holdings,
    now = new Date(),
    windowDays = DEFAULT_WINDOW_DAYS,
    maxCount = DEFAULT_MAX_NOTIFICATIONS,
  } = params;

  const items: ScheduledReminderItem[] = [];
  const endWindowMs = now.getTime() + windowDays * 24 * 60 * 60 * 1000;

  if (settings.notifications.billReminder) {
    for (let monthOffset = 0; monthOffset <= 1; monthOffset++) {
      const refMonth = new Date(
        now.getFullYear(),
        now.getMonth() + monthOffset,
        1
      );
      const y = refMonth.getFullYear();
      const m = refMonth.getMonth();

      for (const loan of loans) {
        if (loan.outstandingPaise <= 0) continue;
        if (loan.cadence === 'yearly' && loan.dueMonth) {
          continue;
        }
        const clampedDay = getClampedDayInMonth(y, m, loan.dueDay);

        const threeDaysBefore = new Date(y, m, clampedDay - 3, 9, 30, 0);
        if (
          threeDaysBefore.getTime() > now.getTime() &&
          threeDaysBefore.getTime() <= endWindowMs
        ) {
          items.push({
            id: `loan-pre-${loan.id}-${y}-${m}`,
            triggerDate: threeDaysBefore,
            title: `EMI due in 3 days: ${loan.name}`,
            body: `${formatCurrency(loan.emiPaise)} due soon. Keep your EMI bucket ready.`,
            route: `/loan/${loan.id}`,
          });
        }

        const dueDayMorning = new Date(y, m, clampedDay, 9, 0, 0);
        if (
          dueDayMorning.getTime() > now.getTime() &&
          dueDayMorning.getTime() <= endWindowMs
        ) {
          items.push({
            id: `loan-due-${loan.id}-${y}-${m}`,
            triggerDate: dueDayMorning,
            title: `EMI due today: ${loan.name}`,
            body: `Mark ${formatCurrency(loan.emiPaise)} paid in 1 tap once debited.`,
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
          items.push({
            id: `salary-${stream.id}-${y}-${m}`,
            triggerDate: creditAt,
            title: `Did ${stream.name} arrive?`,
            body: `Confirm ${formatCurrency(stream.defaultAmountPaise)} in 1 tap to split into your buckets.`,
            route: '/(tabs)',
          });
        }
      }

      for (const h of holdings) {
        if (!h.sipDayOfMonth) continue;
        const sipDay = getClampedDayInMonth(y, m, h.sipDayOfMonth);
        const sipAt = new Date(y, m, sipDay, 9, 15, 0);
        if (sipAt.getTime() > now.getTime() && sipAt.getTime() <= endWindowMs) {
          items.push({
            id: `sip-${h.id}-${y}-${m}`,
            triggerDate: sipAt,
            title: `SIP reminder: ${h.name}`,
            body: `Scheduled monthly SIP day (${sipDay}). Review your allocation in Portfolio.`,
            route: '/trading',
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
          items.push({
            id: `loan-yearly-pre-${loan.id}-${y}`,
            triggerDate: threeDaysBefore,
            title: `Yearly EMI due in 3 days: ${loan.name}`,
            body: `${formatCurrency(loan.emiPaise)} due on ${clampedDay}/${loan.dueMonth}. Keep your EMI bucket ready.`,
            route: `/loan/${loan.id}`,
          });
        }

        const dueDayMorning = new Date(y, dueMonth0, clampedDay, 9, 0, 0);
        if (
          dueDayMorning.getTime() > now.getTime() &&
          dueDayMorning.getTime() <= yearlyHorizonMs
        ) {
          items.push({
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

