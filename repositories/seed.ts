import { calculateSmartSplit } from '@/lib/calculations';
import {
  DEFAULT_BUCKETS,
  DEFAULT_CATEGORIES,
  DEFAULT_SPLIT_RATIO,
} from '@/lib/constants';
import { DEFAULT_CURRENCY, toISODateString } from '@/lib/formatters';
import {
  AppDataSnapshot,
  Bucket,
  Category,
  Expense,
  Goal,
  GoalContribution,
  Holding,
  IncomeEntry,
  IncomeStream,
  Loan,
  RecurringExpense,
  TradeEntry,
  UserSettings,
} from '@/types';

export const SNAPSHOT_VERSION = 2;

export function createDefaultSettings(): UserSettings {
  return {
    id: 'default-user',
    userName: 'Anand',
    currency: DEFAULT_CURRENCY,
    themeMode: 'dark',
    incomeType: 'fixed',
    defaultMonthlyIncomePaise: 1_500_000,
    fixedMonthlyExpenses: [],
    splitRatio: { ...DEFAULT_SPLIT_RATIO },
    onboardingCompleted: false,
    emergencyFundRuleEnabled: true,
    biometricLockEnabled: false,
    notifications: {
      dailyReminder: false,
      billReminder: true,
      weeklySummary: false,
    },
    demoDataEnabled: false,
    enabledModules: {
      gigWork: false,
      trading: false,
    },
    taxSetAsidePercent: 10,
    monthlyTradingCapPaise: 300_000,
    monthlyMaxLossPaise: 150_000,
    updatedAt: new Date().toISOString(),
  };
}

export function createEmptySnapshot(): AppDataSnapshot {
  return {
    version: SNAPSHOT_VERSION,
    exportedAt: new Date().toISOString(),
    settings: createDefaultSettings(),
    buckets: DEFAULT_BUCKETS.map((b) => ({ ...b })),
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    incomeStreams: [],
    incomes: [],
    expenses: [],
    bucketTransfers: [],
    goals: [],
    goalContributions: [],
    recurringExpenses: [],
    loans: [],
    trades: [],
    holdings: [],
  };
}

/**
 * Ensures older persisted snapshots cleanly gain new default buckets/categories/fields.
 */
export function normalizeSnapshot(raw: Partial<AppDataSnapshot>): AppDataSnapshot {
  const empty = createEmptySnapshot();
  const rawBuckets = raw.buckets ?? [];
  const bucketMap = new Map(rawBuckets.map((b) => [b.type, b]));
  const buckets = DEFAULT_BUCKETS.map((def) => bucketMap.get(def.type) ?? { ...def });

  const rawCategories = raw.categories ?? [];
  const catIds = new Set(rawCategories.map((c) => c.id));
  const categories = [
    ...rawCategories,
    ...DEFAULT_CATEGORIES.filter((def) => !catIds.has(def.id)),
  ];

  return {
    version: SNAPSHOT_VERSION,
    exportedAt: raw.exportedAt ?? empty.exportedAt,
    settings: {
      ...empty.settings,
      ...(raw.settings ?? {}),
      notifications: {
        ...empty.settings.notifications,
        ...(raw.settings?.notifications ?? {}),
      },
      enabledModules: {
        ...empty.settings.enabledModules,
        ...(raw.settings?.enabledModules ?? {}),
      },
    },
    buckets,
    categories,
    incomeStreams: raw.incomeStreams ?? [],
    incomes: raw.incomes ?? [],
    expenses: raw.expenses ?? [],
    bucketTransfers: raw.bucketTransfers ?? [],
    goals: raw.goals ?? [],
    goalContributions: raw.goalContributions ?? [],
    recurringExpenses: raw.recurringExpenses ?? [],
    loans: raw.loans ?? [],
    trades: raw.trades ?? [],
    holdings: raw.holdings ?? [],
  };
}

function daysAgoISO(daysAgo: number): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return toISODateString(date);
}

function monthsFromNowISO(months: number): string {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return toISODateString(date);
}

/**
 * Generates a realistic ₹15,000 salary + gig delivery + EMI sample dataset.
 */
export function createDemoSnapshot(
  existingThemeMode?: UserSettings['themeMode']
): AppDataSnapshot {
  const ratio = { ...DEFAULT_SPLIT_RATIO };
  const salaryPaise = 1_500_000; // ₹15,000
  const today = toISODateString(new Date());
  const monthKey = today.slice(0, 7);
  const firstOfMonth = `${monthKey}-01`;

  const settings: UserSettings = {
    ...createDefaultSettings(),
    themeMode: existingThemeMode ?? 'dark',
    onboardingCompleted: true,
    demoDataEnabled: true,
    enabledModules: {
      gigWork: true,
      trading: false,
    },
    fixedMonthlyExpenses: [
      { id: 'fixed-rent', name: 'Rent', amountPaise: 450_000, icon: 'home' },
      { id: 'fixed-food', name: 'Groceries', amountPaise: 200_000, icon: 'utensils' },
      { id: 'fixed-bills', name: 'Internet & Bills', amountPaise: 100_000, icon: 'zap' },
    ],
  };

  const buckets: Bucket[] = DEFAULT_BUCKETS.map((b) => ({ ...b }));
  const categories: Category[] = DEFAULT_CATEGORIES.map((c) => ({ ...c }));

  const incomeStreams: IncomeStream[] = [
    {
      id: 'stream-salary-main',
      name: 'Monthly Salary',
      type: 'salary',
      defaultAmountPaise: salaryPaise,
      creditDayOfMonth: 1,
      active: true,
      lastConfirmedMonth: monthKey,
    },
    {
      id: 'stream-gig-swiggy',
      name: 'Swiggy Delivery',
      type: 'gig',
      defaultAmountPaise: 0,
      platform: 'Swiggy',
      active: true,
    },
  ];

  const loans: Loan[] = [
    {
      id: 'demo-loan-bike',
      name: 'Bike Loan',
      lender: 'HDFC Bank',
      type: 'vehicle',
      principalPaise: 6_000_000,
      annualInterestRate: 10.5,
      tenureMonths: 24,
      emiPaise: 250_000, // ₹2,500/mo
      dueDay: Math.min(28, Math.max(5, new Date().getDate() + 3)),
      startDate: daysAgoISO(180),
      emisPaid: 6,
      outstandingPaise: 4_550_000,
    },
    {
      id: 'demo-loan-phone',
      name: 'Phone No-Cost EMI',
      lender: 'Bajaj Finserv',
      type: 'credit_card',
      principalPaise: 1_800_000,
      annualInterestRate: 0,
      tenureMonths: 12,
      emiPaise: 150_000, // ₹1,500/mo
      dueDay: Math.min(28, Math.max(8, new Date().getDate() + 6)),
      startDate: daysAgoISO(90),
      emisPaid: 3,
      outstandingPaise: 1_350_000,
    },
  ];

  const incomes: IncomeEntry[] = [
    {
      id: 'demo-income-1',
      amountPaise: salaryPaise,
      source: 'salary',
      streamId: 'stream-salary-main',
      isStable: true,
      date: firstOfMonth,
      note: 'Monthly salary',
      splitSnapshot: calculateSmartSplit({
        amountPaise: salaryPaise,
        ratio,
        emisDueRemainingPaise: 400_000,
        needsTargetRemainingPaise: 750_000,
        emergencyFundRemainingPaise: 150_000,
      }),
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-income-gig-1',
      amountPaise: 85_000,
      source: 'gig',
      streamId: 'stream-gig-swiggy',
      isStable: false,
      date: daysAgoISO(1),
      note: 'Evening delivery shift',
      gigDetails: {
        platform: 'Swiggy',
        earningsPaise: 95_000,
        tipsPaise: 10_000,
        fuelCostPaise: 20_000,
        hoursWorked: 5,
        distanceKm: 48,
        taxSetAsidePaise: 8_500,
      },
      splitSnapshot: calculateSmartSplit({
        amountPaise: 85_000,
        ratio,
        isVariableIncome: true,
        taxSetAsidePercent: 10,
      }),
      createdAt: new Date().toISOString(),
    },
  ];

  const expenses: Expense[] = [
    {
      id: 'demo-exp-1',
      amountPaise: 450_000,
      bucketId: 'bucket-needs',
      categoryId: 'cat-rent',
      date: firstOfMonth,
      note: 'Monthly room rent',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-exp-2',
      amountPaise: 145_000,
      bucketId: 'bucket-needs',
      categoryId: 'cat-food',
      date: daysAgoISO(0),
      note: 'Weekly groceries & fruits',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-exp-3',
      amountPaise: 65_000,
      bucketId: 'bucket-needs',
      categoryId: 'cat-transport',
      date: daysAgoISO(1),
      note: 'Petrol & metro recharge',
      isVehicleCost: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-exp-4',
      amountPaise: 35_000,
      bucketId: 'bucket-wants',
      categoryId: 'cat-dining',
      date: daysAgoISO(1),
      note: 'Filter coffee & snacks',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-exp-5',
      amountPaise: 120_000,
      bucketId: 'bucket-wants',
      categoryId: 'cat-shopping',
      date: daysAgoISO(2),
      note: 'Running shoes',
      createdAt: new Date().toISOString(),
    },
  ];

  const goals: Goal[] = [
    {
      id: 'demo-goal-emergency',
      name: 'Emergency Fund',
      icon: 'shield-check',
      targetPaise: 2_250_000,
      savedPaise: 900_000,
      deadline: monthsFromNowISO(8),
      priority: 'high',
      isEmergencyFund: true,
      inflationEnabled: false,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'demo-goal-laptop',
      name: 'Work Laptop',
      icon: 'laptop',
      targetPaise: 4_500_000,
      savedPaise: 1_200_000,
      deadline: monthsFromNowISO(12),
      priority: 'medium',
      inflationEnabled: true,
      createdAt: new Date().toISOString(),
    },
  ];

  const goalContributions: GoalContribution[] = [
    {
      id: 'demo-gc-1',
      goalId: 'demo-goal-emergency',
      amountPaise: 150_000,
      date: firstOfMonth,
      type: 'add',
      note: 'Auto monthly savings split',
    },
  ];

  const recurringExpenses: RecurringExpense[] = [
    {
      id: 'demo-rec-rent',
      template: {
        name: 'Monthly Rent',
        amountPaise: 450_000,
        bucketId: 'bucket-needs',
        categoryId: 'cat-rent',
        note: 'Auto-logged rent',
      },
      dayOfMonth: 1,
      active: true,
      lastPostedMonth: monthKey,
    },
  ];

  const holdings: Holding[] = [
    {
      id: 'demo-holding-nifty',
      name: 'Nifty 50 Index SIP',
      type: 'mutual_fund_sip',
      investedPaise: 1_200_000,
      currentValuePaise: 1_395_000,
      sipDayOfMonth: 10,
      notes: 'Long-term core index allocation',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'demo-holding-ppf',
      name: 'Public Provident Fund (PPF)',
      type: 'ppf',
      investedPaise: 1_000_000,
      currentValuePaise: 1_071_000,
      notes: 'Tax-exempt debt cushion',
      updatedAt: new Date().toISOString(),
    },
  ];

  const trades: TradeEntry[] = [];

  return {
    version: SNAPSHOT_VERSION,
    exportedAt: new Date().toISOString(),
    settings,
    buckets,
    categories,
    incomeStreams,
    incomes,
    expenses,
    bucketTransfers: [],
    goals,
    goalContributions,
    recurringExpenses,
    loans,
    trades,
    holdings,
  };
}
