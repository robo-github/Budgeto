import { create } from 'zustand';

import {
  allocateSavingsAcrossGoals,
  calculateGigEntryNetPaise,
  calculateSmartSplit,
  computeEmergencyFundTargetPaise,
  findDueRecurringExpenses,
  isValidSplitRatio,
} from '@/lib/calculations';
import {
  DEFAULT_BUCKETS,
  DEFAULT_CATEGORIES,
  DEFAULT_SPLIT_RATIO,
} from '@/lib/constants';
import { toISODateString, toMonthKey } from '@/lib/formatters';
import {
  createDefaultSettings,
  createDemoSnapshot,
  createEmptySnapshot,
  getLocalFinanceRepository,
} from '@/repositories';
import {
  AppDataSnapshot,
  Bucket,
  BucketTransfer,
  Category,
  EnabledModules,
  Expense,
  FixedExpenseItem,
  Goal,
  GoalContribution,
  Holding,
  IncomeEntry,
  IncomeSource,
  IncomeStream,
  IncomeStreamType,
  IncomeType,
  Loan,
  LoanRepaymentEntry,
  RecurringExpense,
  SplitRatio,
  SplitSnapshot,
  TradeEntry,
  UserSettings,
} from '@/types';

export interface OnboardingDraft {
  userName: string;
  cashOnHandPaise: number;
  monthlyIncomePaise: number;
  incomeType: IncomeType;
  streams: IncomeStream[];
  enabledModules: EnabledModules;
  onboardingLoans: Loan[];
  fixedExpenses: FixedExpenseItem[];
  splitRatio: SplitRatio;
  recordInitialIncome: boolean;
}

export interface AddIncomeInput {
  amountPaise: number;
  source: IncomeSource;
  date: string;
  note?: string;
  streamId?: string;
  isStable?: boolean;
  applyTaxSetAside?: boolean;
}

export interface AddGigInput {
  date: string;
  platform: string;
  earningsPaise: number;
  tipsPaise: number;
  fuelCostPaise: number;
  hoursWorked: number;
  distanceKm: number;
  applyTaxSetAside: boolean;
  note?: string;
}

export interface LoanPaymentUndoPayload {
  previousLoan: Loan;
  expenseId: string;
}

interface FinanceStoreState {
  isHydrated: boolean;
  isBusy: boolean;
  settings: UserSettings;
  buckets: Bucket[];
  categories: Category[];
  incomeStreams: IncomeStream[];
  incomes: IncomeEntry[];
  expenses: Expense[];
  bucketTransfers: BucketTransfer[];
  goals: Goal[];
  goalContributions: GoalContribution[];
  recurringExpenses: RecurringExpense[];
  loans: Loan[];
  trades: TradeEntry[];
  holdings: Holding[];
  onboardingDraft: OnboardingDraft;
  lastAutoPostedCount: number;

  hydrate: () => Promise<void>;
  clearAutoPostedNotice: () => void;
  updateOnboardingDraft: (partial: Partial<OnboardingDraft>) => void;
  resetOnboardingDraftFromSettings: () => void;
  completeOnboarding: () => Promise<void>;
  updateSettings: (partial: Partial<UserSettings>) => Promise<void>;
  toggleDemoData: (enabled: boolean) => Promise<void>;
  importSnapshotData: (snapshot: AppDataSnapshot) => Promise<void>;
  resetAllData: () => Promise<void>;

  computeSmartSplitForIncome: (params: {
    amountPaise: number;
    monthKey: string;
    isVariableIncome: boolean;
    applyTaxSetAside?: boolean;
  }) => SplitSnapshot;

  addIncomeEntry: (input: AddIncomeInput) => Promise<IncomeEntry>;
  addGigIncome: (input: AddGigInput) => Promise<IncomeEntry>;
  addIncomeStream: (input: {
    name: string;
    type: IncomeStreamType;
    defaultAmountPaise: number;
    creditDayOfMonth?: number;
    platform?: string;
  }) => Promise<IncomeStream>;
  toggleIncomeStream: (streamId: string) => Promise<void>;
  deleteIncomeStream: (streamId: string) => Promise<void>;
  toggleModule: (
    moduleKey: keyof EnabledModules,
    enabled: boolean
  ) => Promise<void>;
  confirmSalaryStream: (streamId: string) => Promise<IncomeEntry | null>;
  moveMoneyBetweenBuckets: (input: {
    fromBucketId: string;
    toBucketId: string;
    amountPaise: number;
    note?: string;
  }) => Promise<BucketTransfer>;
  addCustomCategory: (input: {
    bucketId: string;
    name: string;
    icon: string;
  }) => Promise<Category>;
  deleteCustomCategory: (categoryId: string) => Promise<void>;
  addExpense: (input: {
    amountPaise: number;
    bucketId: string;
    categoryId: string;
    date: string;
    note?: string;
    isVehicleCost?: boolean;
  }) => Promise<Expense>;
  updateExpense: (expense: Expense) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<Expense | null>;
  restoreExpense: (expense: Expense) => Promise<void>;
  addRecurringExpense: (input: {
    name: string;
    amountPaise: number;
    bucketId: string;
    categoryId: string;
    dayOfMonth: number;
    note?: string;
  }) => Promise<RecurringExpense>;
  toggleRecurringExpense: (recurringId: string) => Promise<void>;
  deleteRecurringExpense: (recurringId: string) => Promise<void>;
  upsertLoan: (loan: Loan) => Promise<void>;
  deleteLoan: (loanId: string) => Promise<void>;
  markLoanEmiPaid: (input: {
    loanId: string;
    paidPaise?: number;
    extraPrepaymentPaise?: number;
    lateFeePaise?: number;
    isPartial?: boolean;
    paidDate?: string;
    repaymentMode?: 'full' | 'minimum' | 'custom' | 'emi';
    note?: string;
  }) => Promise<LoanPaymentUndoPayload | null>;
  addCreditCardSpend: (input: {
    loanId: string;
    amountPaise: number;
  }) => Promise<Loan | null>;
  markLoanNotPaid: (input: {
    loanId: string;
    monthKey?: string;
  }) => Promise<Loan | null>;
  undoLoanPayment: (undo: LoanPaymentUndoPayload) => Promise<void>;

  upsertGoal: (goal: Goal) => Promise<Goal>;
  deleteGoal: (goalId: string) => Promise<void>;
  contributeToGoal: (input: {
    goalId: string;
    amountPaise: number;
    type: 'add' | 'withdraw';
    date?: string;
    note?: string;
  }) => Promise<{ goal: Goal; justCompleted: boolean } | null>;
  syncEmergencyFundGoal: () => Promise<Goal>;
  applyPrioritySavingsToGoals: (savingsPaise: number) => Promise<number>;

  upsertTrade: (trade: TradeEntry) => Promise<TradeEntry>;
  upsertTrades: (trades: TradeEntry[]) => Promise<TradeEntry[]>;
  deleteTrade: (tradeId: string) => Promise<void>;
  deleteTrades: (tradeIds: string[]) => Promise<void>;
  withdrawTradingProfitToBudget: (input: {
    amountPaise: number;
    note?: string;
    date?: string;
  }) => Promise<IncomeEntry>;
  upsertHolding: (holding: Holding) => Promise<Holding>;
  setHoldingPaymentStatus: (input: {
    holdingId: string;
    dateIso: string;
    status: 'paid' | 'not_paid' | 'pending';
  }) => Promise<Holding | null>;
  deleteHolding: (holdingId: string) => Promise<void>;
}

const initialDraft: OnboardingDraft = {
  userName: '',
  cashOnHandPaise: 0,
  monthlyIncomePaise: 1_500_000,
  incomeType: 'fixed',
  streams: [],
  enabledModules: {
    gigWork: false,
    trading: false,
  },
  onboardingLoans: [],
  fixedExpenses: [
    { id: 'fixed-rent', name: 'Rent', amountPaise: 0, icon: 'home' },
    { id: 'fixed-food', name: 'Food & Groceries', amountPaise: 0, icon: 'utensils' },
    { id: 'fixed-transport', name: 'Transport', amountPaise: 0, icon: 'car' },
    { id: 'fixed-bills', name: 'Bills & Utilities', amountPaise: 0, icon: 'zap' },
  ],
  splitRatio: { ...DEFAULT_SPLIT_RATIO },
  recordInitialIncome: true,
};

function applyRatioToBuckets(buckets: Bucket[], ratio: SplitRatio): Bucket[] {
  return buckets.map((bucket) => ({
    ...bucket,
    ratio:
      bucket.type === 'needs'
        ? ratio.needs
        : bucket.type === 'wants'
        ? ratio.wants
        : bucket.type === 'savings'
        ? ratio.savings
        : 0,
  }));
}

export const useFinanceStore = create<FinanceStoreState>((set, get) => ({
  isHydrated: false,
  isBusy: false,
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
  onboardingDraft: initialDraft,
  lastAutoPostedCount: 0,

  clearAutoPostedNotice: () => set({ lastAutoPostedCount: 0 }),

  hydrate: async () => {
    const repo = await getLocalFinanceRepository();
    const snapshot = await repo.loadSnapshot();

    // Auto-post due recurring expenses once per month
    const { dueExpenses, updatedRules } = findDueRecurringExpenses(
      snapshot.recurringExpenses,
      new Date()
    );
    if (dueExpenses.length > 0) {
      for (const exp of dueExpenses) {
        await repo.addExpense(exp);
      }
      for (const rule of updatedRules) {
        await repo.upsertRecurringExpense(rule);
      }
    }

    set({
      isHydrated: true,
      settings: snapshot.settings,
      buckets: snapshot.buckets,
      categories: snapshot.categories,
      incomeStreams: snapshot.incomeStreams,
      incomes: snapshot.incomes,
      expenses: [...dueExpenses, ...snapshot.expenses],
      bucketTransfers: snapshot.bucketTransfers,
      goals: snapshot.goals,
      goalContributions: snapshot.goalContributions,
      recurringExpenses: updatedRules,
      loans: snapshot.loans,
      trades: snapshot.trades ?? [],
      holdings: snapshot.holdings ?? [],
      lastAutoPostedCount: dueExpenses.length,
    });
  },

  updateOnboardingDraft: (partial) => {
    set((state) => ({
      onboardingDraft: { ...state.onboardingDraft, ...partial },
    }));
  },

  resetOnboardingDraftFromSettings: () => {
    const { settings, incomeStreams, loans } = get();
    set({
      onboardingDraft: {
        userName: settings.userName,
        cashOnHandPaise: 0,
        monthlyIncomePaise: settings.defaultMonthlyIncomePaise || 1_500_000,
        incomeType: settings.incomeType,
        streams: incomeStreams,
        enabledModules: { ...settings.enabledModules },
        onboardingLoans: loans,
        fixedExpenses:
          settings.fixedMonthlyExpenses.length > 0
            ? settings.fixedMonthlyExpenses
            : initialDraft.fixedExpenses,
        splitRatio: { ...settings.splitRatio },
        recordInitialIncome: get().incomes.length === 0,
      },
    });
  },

  completeOnboarding: async () => {
    const { onboardingDraft, settings, buckets, incomes, incomeStreams, loans } =
      get();
    if (!isValidSplitRatio(onboardingDraft.splitRatio)) {
      throw new Error('Split ratio must total 100%');
    }

    set({ isBusy: true });
    try {
      const repo = await getLocalFinanceRepository();
      const nonZeroFixed = onboardingDraft.fixedExpenses.filter(
        (item) => item.amountPaise > 0
      );
      const hasGig =
        onboardingDraft.enabledModules.gigWork ||
        onboardingDraft.streams.some((s) => s.type === 'gig');
      const hasTrading =
        onboardingDraft.enabledModules.trading ||
        onboardingDraft.streams.some((s) => s.type === 'trading');

      const nextSettings: UserSettings = {
        ...settings,
        userName: onboardingDraft.userName.trim(),
        defaultMonthlyIncomePaise: onboardingDraft.monthlyIncomePaise,
        incomeType: onboardingDraft.incomeType,
        fixedMonthlyExpenses: nonZeroFixed,
        splitRatio: { ...onboardingDraft.splitRatio },
        enabledModules: {
          gigWork: hasGig,
          trading: hasTrading,
        },
        onboardingCompleted: true,
        updatedAt: new Date().toISOString(),
      };

      const nextBuckets = applyRatioToBuckets(buckets, onboardingDraft.splitRatio);

      await repo.saveSettings(nextSettings);
      await repo.saveBuckets(nextBuckets);

      const today = toISODateString(new Date());
      const monthKey = toMonthKey(today);

      // Save configured income streams
      let nextStreams = [...incomeStreams];
      const existingStreamIds = new Set(nextStreams.map((s) => s.id));
      for (const s of onboardingDraft.streams) {
        const prepared: IncomeStream =
          s.type === 'salary' && onboardingDraft.recordInitialIncome
            ? { ...s, lastConfirmedMonth: monthKey }
            : s;
        await repo.upsertIncomeStream(prepared);
        if (existingStreamIds.has(prepared.id)) {
          nextStreams = nextStreams.map((cur) =>
            cur.id === prepared.id ? prepared : cur
          );
        } else {
          nextStreams.push(prepared);
        }
      }

      if (
        nextStreams.length === 0 &&
        onboardingDraft.incomeType === 'fixed' &&
        onboardingDraft.monthlyIncomePaise > 0
      ) {
        const defaultStream: IncomeStream = {
          id: `stream-salary-${Date.now()}`,
          name: 'Monthly Salary',
          type: 'salary',
          defaultAmountPaise: onboardingDraft.monthlyIncomePaise,
          creditDayOfMonth: 1,
          active: true,
          lastConfirmedMonth: onboardingDraft.recordInitialIncome
            ? monthKey
            : undefined,
        };
        await repo.upsertIncomeStream(defaultStream);
        nextStreams = [defaultStream];
      }

      // Save any loans added during onboarding
      let nextLoans = [...loans];
      const existingLoanIds = new Set(nextLoans.map((l) => l.id));
      for (const loan of onboardingDraft.onboardingLoans) {
        await repo.upsertLoan(loan);
        if (existingLoanIds.has(loan.id)) {
          nextLoans = nextLoans.map((l) => (l.id === loan.id ? loan : l));
        } else {
          nextLoans.push(loan);
        }
      }

      let nextIncomes = [...incomes];
      const fixedTotalPaise = nonZeroFixed.reduce(
        (sum, f) => sum + f.amountPaise,
        0
      );
      const emiTotalPaise = nextLoans.reduce(
        (sum, l) => sum + l.emiPaise,
        0
      );

      let fundedEmisSoFar = 0;
      let fundedNeedsSoFar = 0;

      if (onboardingDraft.cashOnHandPaise > 0) {
        const cashSplit = calculateSmartSplit({
          amountPaise: onboardingDraft.cashOnHandPaise,
          ratio: onboardingDraft.splitRatio,
          emisDueRemainingPaise: emiTotalPaise,
          needsTargetRemainingPaise: fixedTotalPaise,
        });
        fundedEmisSoFar += cashSplit.emisPaise;
        fundedNeedsSoFar += cashSplit.needsPaise;

        const cashEntry: IncomeEntry = {
          id: `inc-cash-${Date.now()}`,
          amountPaise: onboardingDraft.cashOnHandPaise,
          source: 'other',
          isStable: false,
          date: today,
          note: 'Starting money & savings on hand',
          splitSnapshot: cashSplit,
          createdAt: new Date().toISOString(),
        };
        await repo.addIncome(cashEntry);
        nextIncomes = [cashEntry, ...nextIncomes];
      }

      if (
        onboardingDraft.recordInitialIncome &&
        onboardingDraft.monthlyIncomePaise > 0
      ) {
        const entry: IncomeEntry = {
          id: `inc-${Date.now() + 1}`,
          amountPaise: onboardingDraft.monthlyIncomePaise,
          source: onboardingDraft.incomeType === 'fixed' ? 'salary' : 'freelance',
          isStable: onboardingDraft.incomeType === 'fixed',
          date: today,
          note: 'Initial monthly income',
          splitSnapshot: calculateSmartSplit({
            amountPaise: onboardingDraft.monthlyIncomePaise,
            ratio: onboardingDraft.splitRatio,
            emisDueRemainingPaise: Math.max(0, emiTotalPaise - fundedEmisSoFar),
            needsTargetRemainingPaise: Math.max(0, fixedTotalPaise - fundedNeedsSoFar),
          }),
          createdAt: new Date().toISOString(),
        };
        await repo.addIncome(entry);
        nextIncomes = [entry, ...nextIncomes];
      }

      set({
        settings: nextSettings,
        buckets: nextBuckets,
        incomeStreams: nextStreams,
        loans: nextLoans,
        incomes: nextIncomes,
        isBusy: false,
      });
    } catch (error) {
      set({ isBusy: false });
      throw error;
    }
  },

  updateSettings: async (partial) => {
    const { settings, buckets } = get();
    if (partial.splitRatio && !isValidSplitRatio(partial.splitRatio)) {
      throw new Error('Split ratio must total 100%');
    }

    const nextSettings: UserSettings = {
      ...settings,
      ...partial,
      updatedAt: new Date().toISOString(),
    };

    const nextBuckets = partial.splitRatio
      ? applyRatioToBuckets(buckets, partial.splitRatio)
      : buckets;

    const repo = await getLocalFinanceRepository();
    await repo.saveSettings(nextSettings);
    if (partial.splitRatio) {
      await repo.saveBuckets(nextBuckets);
    }

    set({ settings: nextSettings, buckets: nextBuckets });
  },

  toggleDemoData: async (enabled) => {
    set({ isBusy: true });
    try {
      const repo = await getLocalFinanceRepository();
      const { settings } = get();

      if (enabled) {
        const demo = createDemoSnapshot(settings.themeMode);
        await repo.importSnapshot(demo);
        set({
          settings: demo.settings,
          buckets: demo.buckets,
          categories: demo.categories,
          incomeStreams: demo.incomeStreams,
          incomes: demo.incomes,
          expenses: demo.expenses,
          bucketTransfers: demo.bucketTransfers,
          goals: demo.goals,
          goalContributions: demo.goalContributions,
          recurringExpenses: demo.recurringExpenses,
          loans: demo.loans,
          trades: demo.trades ?? [],
          holdings: demo.holdings ?? [],
          isBusy: false,
        });
      } else {
        const clean = createEmptySnapshot();
        clean.settings = {
          ...clean.settings,
          userName: settings.userName,
          themeMode: settings.themeMode,
          onboardingCompleted: settings.onboardingCompleted,
          demoDataEnabled: false,
        };
        await repo.importSnapshot(clean);
        set({
          settings: clean.settings,
          buckets: clean.buckets,
          categories: clean.categories,
          incomeStreams: clean.incomeStreams,
          incomes: clean.incomes,
          expenses: clean.expenses,
          bucketTransfers: clean.bucketTransfers,
          goals: clean.goals,
          goalContributions: clean.goalContributions,
          recurringExpenses: clean.recurringExpenses,
          loans: clean.loans,
          trades: clean.trades ?? [],
          holdings: clean.holdings ?? [],
          isBusy: false,
        });
      }
    } catch (error) {
      set({ isBusy: false });
      throw error;
    }
  },

  importSnapshotData: async (snapshot) => {
    set({ isBusy: true });
    try {
      const repo = await getLocalFinanceRepository();
      await repo.importSnapshot(snapshot);
      const reloaded = await repo.loadSnapshot();
      set({
        settings: reloaded.settings,
        buckets: reloaded.buckets,
        categories: reloaded.categories,
        incomeStreams: reloaded.incomeStreams,
        incomes: reloaded.incomes,
        expenses: reloaded.expenses,
        bucketTransfers: reloaded.bucketTransfers,
        goals: reloaded.goals,
        goalContributions: reloaded.goalContributions,
        recurringExpenses: reloaded.recurringExpenses,
        loans: reloaded.loans,
        trades: reloaded.trades ?? [],
        holdings: reloaded.holdings ?? [],
        isBusy: false,
      });
    } catch (error) {
      set({ isBusy: false });
      throw error;
    }
  },

  resetAllData: async () => {
    set({ isBusy: true });
    try {
      const repo = await getLocalFinanceRepository();
      await repo.resetAll();
      const empty = await repo.loadSnapshot();
      set({
        settings: empty.settings,
        buckets: empty.buckets,
        categories: empty.categories,
        incomeStreams: empty.incomeStreams,
        incomes: empty.incomes,
        expenses: empty.expenses,
        bucketTransfers: empty.bucketTransfers,
        goals: empty.goals,
        goalContributions: empty.goalContributions,
        recurringExpenses: empty.recurringExpenses,
        loans: empty.loans,
        trades: empty.trades ?? [],
        holdings: empty.holdings ?? [],
        onboardingDraft: initialDraft,
        isBusy: false,
      });
    } catch (error) {
      set({ isBusy: false });
      throw error;
    }
  },

  computeSmartSplitForIncome: ({
    amountPaise,
    monthKey,
    isVariableIncome,
    applyTaxSetAside = false,
  }) => {
    const { settings, incomes, loans, goals } = get();
    const monthIncomes = incomes.filter((i) => toMonthKey(i.date) === monthKey);

    // 1. EMIs due this month (unpaid loans) minus already funded EMI allocation
    const totalEmiDuePaise = loans
      .filter((l) => l.outstandingPaise > 0 && l.lastPaidMonth !== monthKey)
      .reduce((sum, l) => sum + l.emiPaise, 0);
    const alreadyFundedEmi = monthIncomes.reduce(
      (sum, i) => sum + (i.splitSnapshot.emisPaise ?? 0),
      0
    );
    const emisDueRemainingPaise = Math.max(0, totalEmiDuePaise - alreadyFundedEmi);

    // 2. Fixed Needs target remaining this month
    const fixedNeedsTotal = settings.fixedMonthlyExpenses.reduce(
      (sum, f) => sum + f.amountPaise,
      0
    );
    const alreadyFundedNeeds = monthIncomes.reduce(
      (sum, i) => sum + (i.splitSnapshot.needsPaise ?? 0),
      0
    );
    const needsTargetRemainingPaise = Math.max(
      0,
      fixedNeedsTotal - alreadyFundedNeeds
    );

    // 3. Emergency fund remaining shortfall (if enabled)
    let emergencyFundRemainingPaise = 0;
    if (settings.emergencyFundRuleEnabled) {
      const efGoal = goals.find((g) => g.isEmergencyFund && !g.isCompleted);
      if (efGoal) {
        emergencyFundRemainingPaise = Math.max(
          0,
          efGoal.targetPaise - efGoal.savedPaise
        );
      }
    }

    return calculateSmartSplit({
      amountPaise,
      ratio: settings.splitRatio,
      isVariableIncome,
      taxSetAsidePercent: applyTaxSetAside ? settings.taxSetAsidePercent : 0,
      emisDueRemainingPaise,
      needsTargetRemainingPaise,
      emergencyFundRemainingPaise,
    });
  },

  addIncomeEntry: async (input) => {
    const monthKey = toMonthKey(input.date);
    const isStable =
      input.isStable ?? input.source === 'salary';
    const splitSnapshot = get().computeSmartSplitForIncome({
      amountPaise: input.amountPaise,
      monthKey,
      isVariableIncome: !isStable,
      applyTaxSetAside: input.applyTaxSetAside,
    });

    const entry: IncomeEntry = {
      id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amountPaise: input.amountPaise,
      source: input.source,
      streamId: input.streamId,
      isStable,
      date: input.date,
      note: input.note?.trim() || undefined,
      splitSnapshot,
      createdAt: new Date().toISOString(),
    };

    const repo = await getLocalFinanceRepository();
    await repo.addIncome(entry);

    set((state) => ({
      incomes: [entry, ...state.incomes],
    }));

    return entry;
  },

  addGigIncome: async (input) => {
    const { settings } = get();
    const netPaise = calculateGigEntryNetPaise({
      platform: input.platform,
      earningsPaise: input.earningsPaise,
      tipsPaise: input.tipsPaise,
      fuelCostPaise: input.fuelCostPaise,
      hoursWorked: input.hoursWorked,
      distanceKm: input.distanceKm,
      taxSetAsidePaise: 0,
    });

    const monthKey = toMonthKey(input.date);
    const splitSnapshot = get().computeSmartSplitForIncome({
      amountPaise: netPaise,
      monthKey,
      isVariableIncome: true,
      applyTaxSetAside: input.applyTaxSetAside,
    });

    const entry: IncomeEntry = {
      id: `gig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amountPaise: netPaise,
      source: 'gig',
      isStable: false,
      date: input.date,
      note: input.note?.trim() || `${input.platform} delivery`,
      gigDetails: {
        platform: input.platform,
        earningsPaise: input.earningsPaise,
        tipsPaise: input.tipsPaise,
        fuelCostPaise: input.fuelCostPaise,
        hoursWorked: input.hoursWorked,
        distanceKm: input.distanceKm,
        taxSetAsidePaise: splitSnapshot.taxReservePaise,
      },
      splitSnapshot,
      createdAt: new Date().toISOString(),
    };

    if (input.applyTaxSetAside && settings.taxSetAsidePercent === 0) {
      // Nothing extra needed; handled cleanly
    }

    const repo = await getLocalFinanceRepository();
    await repo.addIncome(entry);
    set((state) => ({
      incomes: [entry, ...state.incomes],
    }));

    return entry;
  },

  addIncomeStream: async (input) => {
    const stream: IncomeStream = {
      id: `stream-${Date.now()}`,
      name: input.name.trim(),
      type: input.type,
      defaultAmountPaise: input.defaultAmountPaise,
      creditDayOfMonth: input.creditDayOfMonth,
      platform: input.platform,
      active: true,
    };

    const repo = await getLocalFinanceRepository();
    await repo.upsertIncomeStream(stream);

    const { settings } = get();
    const shouldEnableGig =
      input.type === 'gig' && !settings.enabledModules.gigWork;
    const shouldEnableTrading =
      input.type === 'trading' && !settings.enabledModules.trading;

    if (shouldEnableGig || shouldEnableTrading) {
      const nextSettings: UserSettings = {
        ...settings,
        enabledModules: {
          gigWork: settings.enabledModules.gigWork || shouldEnableGig,
          trading: settings.enabledModules.trading || shouldEnableTrading,
        },
        updatedAt: new Date().toISOString(),
      };
      await repo.saveSettings(nextSettings);
      set((state) => ({
        settings: nextSettings,
        incomeStreams: [...state.incomeStreams, stream],
      }));
    } else {
      set((state) => ({
        incomeStreams: [...state.incomeStreams, stream],
      }));
    }
    return stream;
  },

  toggleIncomeStream: async (streamId) => {
    const existing = get().incomeStreams.find((s) => s.id === streamId);
    if (!existing) return;
    const updated: IncomeStream = { ...existing, active: !existing.active };
    const repo = await getLocalFinanceRepository();
    await repo.upsertIncomeStream(updated);
    set((state) => ({
      incomeStreams: state.incomeStreams.map((s) =>
        s.id === streamId ? updated : s
      ),
    }));
  },

  deleteIncomeStream: async (streamId) => {
    const repo = await getLocalFinanceRepository();
    await repo.deleteIncomeStream(streamId);
    set((state) => ({
      incomeStreams: state.incomeStreams.filter((s) => s.id !== streamId),
    }));
  },

  toggleModule: async (moduleKey, enabled) => {
    const { settings } = get();
    const nextSettings: UserSettings = {
      ...settings,
      enabledModules: {
        ...settings.enabledModules,
        [moduleKey]: enabled,
      },
      updatedAt: new Date().toISOString(),
    };
    const repo = await getLocalFinanceRepository();
    await repo.saveSettings(nextSettings);
    set({ settings: nextSettings });
  },

  confirmSalaryStream: async (streamId) => {
    const stream = get().incomeStreams.find((s) => s.id === streamId);
    if (!stream || stream.defaultAmountPaise <= 0) {
      return null;
    }
    const today = toISODateString(new Date());
    const monthKey = toMonthKey(today);

    const entry = await get().addIncomeEntry({
      amountPaise: stream.defaultAmountPaise,
      source: 'salary',
      streamId: stream.id,
      isStable: true,
      date: today,
      note: stream.name,
    });

    const updatedStream: IncomeStream = {
      ...stream,
      lastConfirmedMonth: monthKey,
    };
    const repo = await getLocalFinanceRepository();
    await repo.upsertIncomeStream(updatedStream);
    set((state) => ({
      incomeStreams: state.incomeStreams.map((s) =>
        s.id === streamId ? updatedStream : s
      ),
    }));

    return entry;
  },

  moveMoneyBetweenBuckets: async ({
    fromBucketId,
    toBucketId,
    amountPaise,
    note,
  }) => {
    const today = toISODateString(new Date());
    const transfer: BucketTransfer = {
      id: `tr-${Date.now()}`,
      fromBucketId,
      toBucketId,
      amountPaise,
      monthKey: toMonthKey(today),
      date: today,
      note: note?.trim() || undefined,
    };

    const repo = await getLocalFinanceRepository();
    await repo.addBucketTransfer(transfer);
    set((state) => ({
      bucketTransfers: [transfer, ...state.bucketTransfers],
    }));
    return transfer;
  },

  addCustomCategory: async ({ bucketId, name, icon }) => {
    const category: Category = {
      id: `cat-custom-${Date.now()}`,
      bucketId,
      name: name.trim(),
      icon,
      isCustom: true,
    };
    const repo = await getLocalFinanceRepository();
    await repo.upsertCategory(category);
    set((state) => ({
      categories: [...state.categories, category],
    }));
    return category;
  },

  deleteCustomCategory: async (categoryId) => {
    const repo = await getLocalFinanceRepository();
    await repo.deleteCategory(categoryId);
    set((state) => ({
      categories: state.categories.filter((c) => c.id !== categoryId),
    }));
  },

  addExpense: async (input) => {
    const expense: Expense = {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amountPaise: input.amountPaise,
      bucketId: input.bucketId,
      categoryId: input.categoryId,
      date: input.date,
      note: input.note?.trim() || undefined,
      isVehicleCost: input.isVehicleCost || undefined,
      createdAt: new Date().toISOString(),
    };
    const repo = await getLocalFinanceRepository();
    await repo.addExpense(expense);
    set((state) => ({
      expenses: [expense, ...state.expenses],
    }));
    return expense;
  },

  updateExpense: async (expense) => {
    const repo = await getLocalFinanceRepository();
    await repo.updateExpense(expense);
    set((state) => ({
      expenses: state.expenses.map((e) => (e.id === expense.id ? expense : e)),
    }));
  },

  deleteExpense: async (expenseId) => {
    const existing = get().expenses.find((e) => e.id === expenseId) ?? null;
    if (!existing) return null;
    const repo = await getLocalFinanceRepository();
    await repo.deleteExpense(expenseId);
    set((state) => ({
      expenses: state.expenses.filter((e) => e.id !== expenseId),
    }));
    return existing;
  },

  restoreExpense: async (expense) => {
    const repo = await getLocalFinanceRepository();
    await repo.addExpense(expense);
    set((state) => ({
      expenses: [expense, ...state.expenses],
    }));
  },

  addRecurringExpense: async (input) => {
    const rule: RecurringExpense = {
      id: `rec-${Date.now()}`,
      template: {
        name: input.name.trim(),
        amountPaise: input.amountPaise,
        bucketId: input.bucketId,
        categoryId: input.categoryId,
        note: input.note?.trim() || undefined,
      },
      dayOfMonth: Math.max(1, Math.min(31, Math.round(input.dayOfMonth))),
      active: true,
    };

    const repo = await getLocalFinanceRepository();
    const { dueExpenses, updatedRules } = findDueRecurringExpenses([rule], new Date());
    const finalRule = updatedRules[0] ?? rule;
    await repo.upsertRecurringExpense(finalRule);
    for (const exp of dueExpenses) {
      await repo.addExpense(exp);
    }

    set((state) => ({
      recurringExpenses: [...state.recurringExpenses, finalRule],
      expenses: [...dueExpenses, ...state.expenses],
    }));
    return finalRule;
  },

  toggleRecurringExpense: async (recurringId) => {
    const existing = get().recurringExpenses.find((r) => r.id === recurringId);
    if (!existing) return;
    const updated: RecurringExpense = {
      ...existing,
      active: !existing.active,
    };
    const repo = await getLocalFinanceRepository();
    await repo.upsertRecurringExpense(updated);
    set((state) => ({
      recurringExpenses: state.recurringExpenses.map((r) =>
        r.id === recurringId ? updated : r
      ),
    }));
  },

  deleteRecurringExpense: async (recurringId) => {
    const repo = await getLocalFinanceRepository();
    await repo.deleteRecurringExpense(recurringId);
    set((state) => ({
      recurringExpenses: state.recurringExpenses.filter(
        (r) => r.id !== recurringId
      ),
    }));
  },

  upsertLoan: async (loan) => {
    const repo = await getLocalFinanceRepository();
    await repo.upsertLoan(loan);
    set((state) => {
      const exists = state.loans.some((l) => l.id === loan.id);
      return {
        loans: exists
          ? state.loans.map((l) => (l.id === loan.id ? loan : l))
          : [loan, ...state.loans],
      };
    });
  },

  deleteLoan: async (loanId) => {
    const repo = await getLocalFinanceRepository();
    await repo.deleteLoan(loanId);
    set((state) => ({
      loans: state.loans.filter((l) => l.id !== loanId),
    }));
  },

  markLoanEmiPaid: async ({
    loanId,
    paidPaise,
    extraPrepaymentPaise = 0,
    lateFeePaise = 0,
    isPartial = false,
    paidDate,
    repaymentMode,
    note,
  }) => {
    const existing = get().loans.find((l) => l.id === loanId);
    if (!existing) return null;

    const effectiveDate =
      paidDate && /^\d{4}-\d{2}-\d{2}$/.test(paidDate.trim())
        ? paidDate.trim()
        : toISODateString(new Date());
    const monthKey = toMonthKey(effectiveDate);
    const isCard = existing.type === 'credit_card';
    const defaultScheduledAmount = isCard
      ? existing.emiPaise > 0
        ? Math.min(existing.outstandingPaise, existing.emiPaise)
        : existing.outstandingPaise
      : existing.emiPaise;
    const emiPaidAmount =
      paidPaise !== undefined ? Math.max(0, paidPaise) : defaultScheduledAmount;
    const cleanExtra = Math.max(0, extraPrepaymentPaise);
    const cleanLateFee = Math.max(0, lateFeePaise);
    const totalOutflow = emiPaidAmount + cleanExtra + cleanLateFee;

    if (totalOutflow <= 0) return null;

    const monthlyInterest =
      !isCard && existing.annualInterestRate > 0
        ? Math.round(
            (existing.outstandingPaise * existing.annualInterestRate) / 12 / 100
          )
        : 0;
    const principalFromEmi =
      isCard || isPartial
        ? emiPaidAmount
        : Math.max(0, emiPaidAmount - monthlyInterest);
    const totalPrincipalReduction = principalFromEmi + cleanExtra;
    const nextOutstanding = Math.max(
      0,
      existing.outstandingPaise - totalPrincipalReduction
    );

    const repaidContribution = emiPaidAmount + cleanExtra;
    const resolvedMode: LoanRepaymentEntry['mode'] =
      repaymentMode ??
      (isCard
        ? nextOutstanding === 0
          ? 'full'
          : isPartial
            ? 'custom'
            : 'minimum'
        : isPartial
          ? 'custom'
          : 'emi');

    const emiBucket =
      get().buckets.find((b) => b.type === 'emis')?.id ?? 'bucket-emis';
    const noteParts = [existing.name];
    if (isCard) {
      noteParts.push(
        resolvedMode === 'full'
          ? 'Credit Card Full Repay'
          : resolvedMode === 'minimum'
            ? 'Credit Card Min Repay'
            : 'Credit Card Repay'
      );
    } else if (isPartial) {
      noteParts.push('Partial EMI');
    } else if (cleanExtra > 0) {
      noteParts.push('EMI + Prepayment');
    } else {
      noteParts.push('EMI payment');
    }
    if (cleanLateFee > 0) noteParts.push('incl. late fee');
    if (note?.trim()) noteParts.push(note.trim());

    const expense = await get().addExpense({
      amountPaise: totalOutflow,
      bucketId: emiBucket,
      categoryId: 'cat-emi-payment',
      date: effectiveDate,
      note: noteParts.join(' • '),
    });

    const repaymentEntry: LoanRepaymentEntry = {
      id: `repay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      amountPaise: totalOutflow,
      lateFeePaise: cleanLateFee > 0 ? cleanLateFee : undefined,
      date: effectiveDate,
      mode: resolvedMode,
      note: note?.trim() || undefined,
      expenseId: expense.id,
    };

    const markMonthSettled = isCard
      ? nextOutstanding === 0 ||
        (!isPartial && existing.emiPaise > 0 && repaidContribution >= existing.emiPaise)
      : !isPartial;

    const updatedLoan: Loan = {
      ...existing,
      outstandingPaise: nextOutstanding,
      emisPaid:
        !isCard && isPartial ? existing.emisPaid : existing.emisPaid + 1,
      lastPaidMonth: markMonthSettled ? monthKey : existing.lastPaidMonth,
      skippedMonths: markMonthSettled
        ? (existing.skippedMonths ?? []).filter((m) => m !== monthKey)
        : existing.skippedMonths,
      totalRepaidPaise: (existing.totalRepaidPaise ?? 0) + repaidContribution,
      lastPaidAmountPaise: totalOutflow,
      lastPaidDate: effectiveDate,
      repaymentHistory: [repaymentEntry, ...(existing.repaymentHistory ?? [])].slice(
        0,
        100
      ),
    };

    const repo = await getLocalFinanceRepository();
    await repo.upsertLoan(updatedLoan);
    set((state) => ({
      loans: state.loans.map((l) => (l.id === loanId ? updatedLoan : l)),
    }));

    return { previousLoan: existing, expenseId: expense.id };
  },

  addCreditCardSpend: async ({ loanId, amountPaise }) => {
    const existing = get().loans.find((l) => l.id === loanId);
    const cleanAmount = Math.max(0, Math.round(amountPaise));
    if (!existing || cleanAmount <= 0) return null;

    const nextOutstanding = existing.outstandingPaise + cleanAmount;
    const updatedLoan: Loan = {
      ...existing,
      outstandingPaise: nextOutstanding,
      principalPaise: Math.max(existing.principalPaise, nextOutstanding),
      // Clear lastPaidMonth if a fresh bill cycle balance is added above ₹0
      lastPaidMonth:
        existing.outstandingPaise === 0 ? undefined : existing.lastPaidMonth,
    };

    const repo = await getLocalFinanceRepository();
    await repo.upsertLoan(updatedLoan);
    set((state) => ({
      loans: state.loans.map((l) => (l.id === loanId ? updatedLoan : l)),
    }));
    return updatedLoan;
  },

  markLoanNotPaid: async ({ loanId, monthKey }) => {
    const existing = get().loans.find((l) => l.id === loanId);
    if (!existing) return null;

    const targetMonth = monthKey ?? toMonthKey(toISODateString(new Date()));
    const history = existing.repaymentHistory ?? [];
    const matchingEntry = history.find((e) => e.date.startsWith(targetMonth));

    const repo = await getLocalFinanceRepository();
    let nextOutstanding = existing.outstandingPaise;
    let nextTotalRepaid = existing.totalRepaidPaise ?? 0;
    let nextEmisPaid = existing.emisPaid;
    let nextHistory = history;
    let removedExpenseId: string | undefined;

    if (matchingEntry) {
      const principalReverted = Math.max(
        0,
        matchingEntry.amountPaise - (matchingEntry.lateFeePaise ?? 0)
      );
      nextOutstanding = existing.outstandingPaise + principalReverted;
      nextTotalRepaid = Math.max(0, nextTotalRepaid - principalReverted);
      nextEmisPaid = Math.max(0, existing.emisPaid - 1);
      nextHistory = history.filter((e) => e.id !== matchingEntry.id);
      if (matchingEntry.expenseId) {
        removedExpenseId = matchingEntry.expenseId;
        await repo.deleteExpense(matchingEntry.expenseId);
      }
    }

    const prevEntry = nextHistory[0];
    const nextSkipped = Array.from(
      new Set([targetMonth, ...(existing.skippedMonths ?? [])])
    );

    const updatedLoan: Loan = {
      ...existing,
      outstandingPaise: nextOutstanding,
      totalRepaidPaise: nextTotalRepaid,
      emisPaid: nextEmisPaid,
      lastPaidMonth:
        existing.lastPaidMonth === targetMonth
          ? prevEntry
            ? toMonthKey(prevEntry.date)
            : undefined
          : existing.lastPaidMonth,
      lastPaidAmountPaise: prevEntry ? prevEntry.amountPaise : undefined,
      lastPaidDate: prevEntry ? prevEntry.date : undefined,
      repaymentHistory: nextHistory,
      skippedMonths: nextSkipped,
    };

    await repo.upsertLoan(updatedLoan);
    set((state) => ({
      loans: state.loans.map((l) => (l.id === loanId ? updatedLoan : l)),
      ...(removedExpenseId
        ? { expenses: state.expenses.filter((e) => e.id !== removedExpenseId) }
        : {}),
    }));
    return updatedLoan;
  },

  undoLoanPayment: async ({ previousLoan, expenseId }) => {
    const repo = await getLocalFinanceRepository();
    await repo.upsertLoan(previousLoan);
    await repo.deleteExpense(expenseId);
    set((state) => ({
      loans: state.loans.map((l) =>
        l.id === previousLoan.id ? previousLoan : l
      ),
      expenses: state.expenses.filter((e) => e.id !== expenseId),
    }));
  },

  upsertGoal: async (goal) => {
    const isCompleted = goal.targetPaise > 0 && goal.savedPaise >= goal.targetPaise;
    const normalized: Goal = {
      ...goal,
      isCompleted: goal.isCompleted ?? isCompleted,
      completedAt:
        isCompleted && !goal.completedAt
          ? new Date().toISOString()
          : goal.completedAt,
    };
    const repo = await getLocalFinanceRepository();
    await repo.upsertGoal(normalized);
    set((state) => {
      const exists = state.goals.some((g) => g.id === normalized.id);
      return {
        goals: exists
          ? state.goals.map((g) => (g.id === normalized.id ? normalized : g))
          : [normalized, ...state.goals],
      };
    });
    return normalized;
  },

  deleteGoal: async (goalId) => {
    const repo = await getLocalFinanceRepository();
    await repo.deleteGoal(goalId);
    set((state) => ({
      goals: state.goals.filter((g) => g.id !== goalId),
      goalContributions: state.goalContributions.filter(
        (c) => c.goalId !== goalId
      ),
    }));
  },

  contributeToGoal: async ({ goalId, amountPaise, type, date, note }) => {
    const existing = get().goals.find((g) => g.id === goalId);
    if (!existing) return null;

    const cleanAmount = Math.max(0, Math.round(amountPaise));
    if (cleanAmount <= 0) return null;

    const effectiveDelta = type === 'add' ? cleanAmount : -cleanAmount;
    const nextSaved = Math.max(0, existing.savedPaise + effectiveDelta);
    const wasCompleted = Boolean(existing.isCompleted);
    const isNowCompleted =
      existing.targetPaise > 0 && nextSaved >= existing.targetPaise;

    const updatedGoal: Goal = {
      ...existing,
      savedPaise: nextSaved,
      isCompleted: isNowCompleted,
      completedAt: isNowCompleted
        ? existing.completedAt ?? new Date().toISOString()
        : undefined,
    };

    const contribution: GoalContribution = {
      id: `gc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      goalId,
      amountPaise: cleanAmount,
      date: date ?? toISODateString(new Date()),
      type,
      note: note?.trim() || undefined,
    };

    const repo = await getLocalFinanceRepository();
    await repo.upsertGoal(updatedGoal);
    await repo.addGoalContribution(contribution);

    set((state) => ({
      goals: state.goals.map((g) => (g.id === goalId ? updatedGoal : g)),
      goalContributions: [contribution, ...state.goalContributions],
    }));

    return {
      goal: updatedGoal,
      justCompleted: !wasCompleted && isNowCompleted,
    };
  },

  syncEmergencyFundGoal: async () => {
    const { settings, loans, goals } = get();
    const targetPaise = Math.max(
      100_000,
      computeEmergencyFundTargetPaise({ settings, loans })
    );
    const existingEf = goals.find((g) => g.isEmergencyFund);

    const deadlineDate = new Date();
    deadlineDate.setMonth(deadlineDate.getMonth() + 6);

    const nextGoal: Goal = existingEf
      ? {
          ...existingEf,
          targetPaise,
          isCompleted: existingEf.savedPaise >= targetPaise,
          completedAt:
            existingEf.savedPaise >= targetPaise
              ? existingEf.completedAt ?? new Date().toISOString()
              : undefined,
        }
      : {
          id: `goal-ef-${Date.now()}`,
          name: 'Emergency Fund',
          icon: 'shield-check',
          targetPaise,
          savedPaise: 0,
          deadline: toISODateString(deadlineDate),
          priority: 'high',
          isEmergencyFund: true,
          inflationEnabled: false,
          createdAt: new Date().toISOString(),
        };

    return get().upsertGoal(nextGoal);
  },

  applyPrioritySavingsToGoals: async (savingsPaise) => {
    const { settings, loans, goals } = get();
    const emergencyTargetPaise = computeEmergencyFundTargetPaise({
      settings,
      loans,
    });
    const plan = allocateSavingsAcrossGoals({
      savingsPaise,
      goals,
      emergencyFundRuleEnabled: settings.emergencyFundRuleEnabled,
      emergencyTargetPaise,
    });

    if (plan.allocations.length === 0) return 0;

    const today = toISODateString(new Date());
    for (const item of plan.allocations) {
      await get().contributeToGoal({
        goalId: item.goalId,
        amountPaise: item.amountPaise,
        type: 'add',
        date: today,
        note: 'Auto-funded by priority rule',
      });
    }

    return plan.totalAllocatedPaise;
  },

  upsertTrade: async (trade) => {
    const repo = await getLocalFinanceRepository();
    await repo.upsertTrade(trade);
    set((state) => {
      const exists = state.trades.some((t) => t.id === trade.id);
      return {
        trades: exists
          ? state.trades.map((t) => (t.id === trade.id ? trade : t))
          : [trade, ...state.trades],
      };
    });
    return trade;
  },

  upsertTrades: async (incoming) => {
    if (incoming.length === 0) return [];
    const repo = await getLocalFinanceRepository();
    for (const trade of incoming) {
      await repo.upsertTrade(trade);
    }
    const byId = new Map(incoming.map((t) => [t.id, t]));
    set((state) => {
      const updated = state.trades.map((t) => byId.get(t.id) ?? t);
      const existingIds = new Set(state.trades.map((t) => t.id));
      const added = incoming.filter((t) => !existingIds.has(t.id));
      return {
        trades: [...added, ...updated],
      };
    });
    return incoming;
  },

  deleteTrade: async (tradeId) => {
    const repo = await getLocalFinanceRepository();
    await repo.deleteTrade(tradeId);
    set((state) => ({
      trades: state.trades.filter((t) => t.id !== tradeId),
    }));
  },

  deleteTrades: async (tradeIds) => {
    if (tradeIds.length === 0) return;
    const repo = await getLocalFinanceRepository();
    for (const id of tradeIds) {
      await repo.deleteTrade(id);
    }
    const idSet = new Set(tradeIds);
    set((state) => ({
      trades: state.trades.filter((t) => !idSet.has(t.id)),
    }));
  },

  withdrawTradingProfitToBudget: async ({ amountPaise, note, date }) => {
    const cleanAmount = Math.max(0, Math.round(amountPaise));
    if (cleanAmount <= 0) {
      throw new Error('Withdrawal amount must be positive');
    }
    return get().addIncomeEntry({
      amountPaise: cleanAmount,
      source: 'trading',
      date: date ?? toISODateString(new Date()),
      isStable: false,
      applyTaxSetAside: false,
      note: note?.trim() || 'Trading profit withdrawal',
    });
  },

  upsertHolding: async (holding) => {
    const repo = await getLocalFinanceRepository();
    await repo.upsertHolding(holding);
    set((state) => {
      const exists = state.holdings.some((h) => h.id === holding.id);
      return {
        holdings: exists
          ? state.holdings.map((h) => (h.id === holding.id ? holding : h))
          : [holding, ...state.holdings],
      };
    });
    return holding;
  },

  setHoldingPaymentStatus: async ({ holdingId, dateIso, status }) => {
    const existing = get().holdings.find((h) => h.id === holdingId);
    if (!existing) return null;

    const cleanDate = dateIso.trim();
    const isMonthly = existing.cadence !== 'daily';
    const matchPrefix = isMonthly ? cleanDate.slice(0, 7) : cleanDate;

    const paidSet = new Set<string>(existing.paidDates ?? []);
    if (existing.lastContributionDate) {
      paidSet.add(existing.lastContributionDate);
    }
    const skippedSet = new Set<string>(existing.skippedDates ?? []);

    const wasPaid = Array.from(paidSet).some((d) =>
      isMonthly ? d.startsWith(matchPrefix) : d === matchPrefix
    );
    const inst = Math.max(0, Math.round(existing.installmentPaise ?? 0));

    let nextInvested = existing.investedPaise;
    let nextCurrent = existing.currentValuePaise;

    if (status === 'paid') {
      if (!wasPaid && inst > 0) {
        nextInvested += inst;
        nextCurrent += inst;
      }
      paidSet.add(cleanDate);
      for (const s of Array.from(skippedSet)) {
        if (isMonthly ? s.startsWith(matchPrefix) : s === matchPrefix) {
          skippedSet.delete(s);
        }
      }
    } else {
      if (wasPaid && inst > 0) {
        nextInvested = Math.max(0, nextInvested - inst);
        nextCurrent = Math.max(0, nextCurrent - inst);
      }
      for (const p of Array.from(paidSet)) {
        if (isMonthly ? p.startsWith(matchPrefix) : p === matchPrefix) {
          paidSet.delete(p);
        }
      }
      if (status === 'not_paid') {
        skippedSet.add(cleanDate);
      } else {
        for (const s of Array.from(skippedSet)) {
          if (isMonthly ? s.startsWith(matchPrefix) : s === matchPrefix) {
            skippedSet.delete(s);
          }
        }
      }
    }

    const sortedPaid = Array.from(paidSet).sort();
    const updatedHolding: Holding = {
      ...existing,
      investedPaise: nextInvested,
      currentValuePaise: nextCurrent,
      paidDates: sortedPaid,
      skippedDates: Array.from(skippedSet).sort(),
      lastContributionDate: sortedPaid[sortedPaid.length - 1],
      updatedAt: new Date().toISOString(),
    };

    const repo = await getLocalFinanceRepository();
    await repo.upsertHolding(updatedHolding);
    set((state) => ({
      holdings: state.holdings.map((h) =>
        h.id === holdingId ? updatedHolding : h
      ),
    }));
    return updatedHolding;
  },

  deleteHolding: async (holdingId) => {
    const repo = await getLocalFinanceRepository();
    await repo.deleteHolding(holdingId);
    set((state) => ({
      holdings: state.holdings.filter((h) => h.id !== holdingId),
    }));
  },
}));
