import { buildScheduledReminderPlan } from '@/lib/notifications/planner';
import { createDefaultSettings } from '@/repositories/seed';
import { Holding, IncomeStream, Loan, RecurringExpense } from '@/types';

describe('Rolling local notification planner', () => {
  it('plans loan EMI (-3d/-1d/0d), salary check-in, SIP (-3d/-1d/0d), weekly, and daily notifications within cap', () => {
    const now = new Date(2026, 5, 1, 8, 0, 0); // June 1, 2026 08:00 AM
    const settings = {
      ...createDefaultSettings(),
      notifications: {
        dailyReminder: true,
        billReminder: true,
        weeklySummary: true,
      },
    };

    const loans: Loan[] = [
      {
        id: 'l1',
        name: 'Home Loan',
        lender: 'SBI',
        type: 'home',
        principalPaise: 5_000_000,
        annualInterestRate: 8.5,
        tenureMonths: 60,
        emiPaise: 100_000,
        dueDay: 10,
        startDate: '2026-01-01',
        emisPaid: 4,
        outstandingPaise: 4_600_000,
      },
    ];

    const incomeStreams: IncomeStream[] = [
      {
        id: 's1',
        name: 'Primary Salary',
        type: 'salary',
        defaultAmountPaise: 1_500_000,
        creditDayOfMonth: 5,
        active: true,
      },
    ];

    const holdings: Holding[] = [
      {
        id: 'h1',
        name: 'Nifty 50 SIP',
        type: 'mutual_fund_sip',
        investedPaise: 500_000,
        currentValuePaise: 550_000,
        sipDayOfMonth: 15,
        updatedAt: '2026-06-01T00:00:00Z',
      },
    ];

    const plan = buildScheduledReminderPlan({
      settings,
      loans,
      incomeStreams,
      holdings,
      now,
      windowDays: 40,
      maxCount: 45,
    });

    expect(plan.length).toBeLessThanOrEqual(45);
    expect(plan.length).toBeGreaterThan(20);
    expect(plan.some((p) => p.title.includes('EMI due in 3 days: Home Loan'))).toBe(true);
    expect(plan.some((p) => p.title.includes('EMI due tomorrow: Home Loan'))).toBe(true);
    expect(plan.some((p) => p.title.includes('EMI due today: Home Loan'))).toBe(true);
    expect(plan.some((p) => p.title.includes('Did Primary Salary arrive?'))).toBe(true);
    expect(plan.some((p) => p.title.includes('SIP due in 3 days: Nifty 50 SIP'))).toBe(true);
    expect(plan.some((p) => p.title.includes('SIP due tomorrow: Nifty 50 SIP'))).toBe(true);
    expect(plan.some((p) => p.title.includes('SIP reminder: Nifty 50 SIP'))).toBe(true);
    expect(plan.some((p) => p.title.includes('Weekly Money Check-In'))).toBe(true);
    expect(plan.some((p) => p.title.includes('Evening expense check-in'))).toBe(true);
  });

  it('schedules zero notifications when all notification toggles are disabled', () => {
    const settings = {
      ...createDefaultSettings(),
      notifications: {
        dailyReminder: false,
        billReminder: false,
        weeklySummary: false,
      },
    };

    const plan = buildScheduledReminderPlan({
      settings,
      loans: [],
      incomeStreams: [],
      holdings: [],
      now: new Date(2026, 5, 1, 8, 0, 0),
    });

    expect(plan).toEqual([]);
  });

  it('schedules yearly loan reminders only on the specified dueMonth and dueDay', () => {
    const now = new Date(2026, 0, 10, 8, 0, 0); // Jan 10, 2026
    const settings = {
      ...createDefaultSettings(),
      notifications: {
        dailyReminder: false,
        billReminder: true,
        weeklySummary: false,
      },
    };
    const yearlyLoan: Loan = {
      id: 'yearly-loan-1',
      name: 'Annual Car Insurance Loan',
      lender: 'HDFC',
      type: 'vehicle',
      cadence: 'yearly',
      dueMonth: 9, // September
      dueDay: 20,
      principalPaise: 1_500_000,
      annualInterestRate: 0,
      tenureMonths: 12,
      emiPaise: 1_500_000,
      startDate: '2026-01-01',
      emisPaid: 0,
      outstandingPaise: 1_500_000,
    };

    const plan = buildScheduledReminderPlan({
      settings,
      loans: [yearlyLoan],
      incomeStreams: [],
      holdings: [],
      now,
      windowDays: 40,
      maxCount: 45,
    });

    expect(plan).toHaveLength(3);
    expect(plan[0]?.title).toContain('Yearly EMI due in 3 days');
    expect(plan[0]?.triggerDate.getMonth()).toBe(8); // September (0-indexed 8)
    expect(plan[0]?.triggerDate.getDate()).toBe(17);
    expect(plan[1]?.title).toContain('Yearly EMI due tomorrow');
    expect(plan[1]?.triggerDate.getMonth()).toBe(8);
    expect(plan[1]?.triggerDate.getDate()).toBe(19);
    expect(plan[2]?.title).toContain('Yearly EMI due today');
    expect(plan[2]?.triggerDate.getMonth()).toBe(8);
    expect(plan[2]?.triggerDate.getDate()).toBe(20);
  });

  it('plans daily bank investment reminders and 3-tier recurring bill due notifications', () => {
    const now = new Date(2026, 5, 1, 8, 0, 0);
    const settings = {
      ...createDefaultSettings(),
      notifications: {
        dailyReminder: false,
        billReminder: true,
        weeklySummary: false,
      },
    };
    const dailyHolding: Holding = {
      id: 'h-daily-1',
      name: 'HDFC Daily Invest',
      type: 'daily_plan',
      cadence: 'daily',
      installmentPaise: 20_000,
      accountName: 'HDFC Bank',
      investedPaise: 0,
      currentValuePaise: 0,
      updatedAt: '2026-06-01T00:00:00Z',
    };
    const bill: RecurringExpense = {
      id: 'rec-1',
      template: {
        name: 'Wi-Fi Fiber',
        amountPaise: 99_900,
        bucketId: 'bucket-needs',
        categoryId: 'cat-bills',
      },
      dayOfMonth: 12,
      active: true,
    };

    const plan = buildScheduledReminderPlan({
      settings,
      loans: [],
      incomeStreams: [],
      holdings: [dailyHolding],
      recurringExpenses: [bill],
      now,
      windowDays: 40,
      maxCount: 45,
    });

    expect(
      plan.some(
        (p) =>
          p.title.includes('Daily invest plan: HDFC Daily Invest') &&
          p.body.includes('HDFC Bank')
      )
    ).toBe(true);
    expect(plan.some((p) => p.title.includes('Bill due in 3 days: Wi-Fi Fiber'))).toBe(true);
    expect(plan.some((p) => p.title.includes('Bill due tomorrow: Wi-Fi Fiber'))).toBe(true);
    expect(plan.some((p) => p.title.includes('Bill due today: Wi-Fi Fiber'))).toBe(true);
  });

  it('plans 3-tier credit card repay alerts and skips months already marked paid', () => {
    const now = new Date(2026, 11, 1, 8, 0, 0); // Dec 1, 2026
    const settings = {
      ...createDefaultSettings(),
      notifications: {
        dailyReminder: false,
        billReminder: true,
        weeklySummary: false,
      },
    };
    const card: Loan = {
      id: 'cc-1',
      name: 'HDFC Millennia',
      lender: 'HDFC',
      type: 'credit_card',
      principalPaise: 10_000_000,
      creditLimitPaise: 10_000_000,
      annualInterestRate: 0,
      tenureMonths: 1,
      emiPaise: 500_000, // ₹5,000 min/planned
      dueDay: 15,
      startDate: '2026-11-01',
      emisPaid: 0,
      outstandingPaise: 2_500_000, // ₹25,000 total due
    };

    const plan = buildScheduledReminderPlan({
      settings,
      loans: [card],
      incomeStreams: [],
      holdings: [],
      now,
      windowDays: 40,
      maxCount: 45,
    });

    expect(
      plan.some(
        (p) =>
          p.title.includes('Credit card due in 3 days: HDFC Millennia') &&
          p.triggerDate.getMonth() === 11 &&
          p.triggerDate.getDate() === 12
      )
    ).toBe(true);
    expect(
      plan.some(
        (p) =>
          p.title.includes('Credit card due tomorrow: HDFC Millennia') &&
          p.triggerDate.getMonth() === 11 &&
          p.triggerDate.getDate() === 14
      )
    ).toBe(true);
    expect(
      plan.some(
        (p) =>
          p.title.includes('Credit card due today: HDFC Millennia') &&
          p.triggerDate.getMonth() === 11 &&
          p.triggerDate.getDate() === 15
      )
    ).toBe(true);

    // When December is already settled, December alerts are suppressed while January stays armed
    const settledDecPlan = buildScheduledReminderPlan({
      settings,
      loans: [{ ...card, lastPaidMonth: '2026-12' }],
      incomeStreams: [],
      holdings: [],
      now,
      windowDays: 40,
      maxCount: 45,
    });
    expect(settledDecPlan.some((p) => p.triggerDate.getMonth() === 11)).toBe(false);

    // Zero alerts when card due is cleared (₹0)
    const zeroPlan = buildScheduledReminderPlan({
      settings,
      loans: [{ ...card, outstandingPaise: 0 }],
      incomeStreams: [],
      holdings: [],
      now,
      windowDays: 40,
      maxCount: 45,
    });
    expect(zeroPlan).toEqual([]);
  });
});
