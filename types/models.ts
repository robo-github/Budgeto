export type CurrencyCode = 'INR';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  locale: string;
  subunitsPerUnit: number;
  decimalDigits: number;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export type IncomeType = 'fixed' | 'irregular';

export type IncomeSource =
  | 'salary'
  | 'freelance'
  | 'gig'
  | 'trading'
  | 'rental'
  | 'gift'
  | 'other';

export type IncomeStreamType =
  | 'salary'
  | 'freelance'
  | 'gig'
  | 'trading'
  | 'rental'
  | 'other';

export interface EnabledModules {
  gigWork: boolean;
  trading: boolean;
}

export type BucketType = 'emis' | 'needs' | 'wants' | 'savings' | 'trading';

export type GoalPriority = 'high' | 'medium' | 'low';

export interface SplitRatio {
  needs: number;
  wants: number;
  savings: number;
}

export interface SplitSnapshot {
  emisPaise: number;
  needsPaise: number;
  wantsPaise: number;
  savingsPaise: number;
  emergencyFundPaise: number;
  taxReservePaise: number;
  tradingPaise: number;
  ratio: SplitRatio;
  mode: 'smart' | 'simple';
}

export interface GigDetails {
  platform: string;
  earningsPaise: number;
  tipsPaise: number;
  fuelCostPaise: number;
  hoursWorked: number;
  distanceKm: number;
  taxSetAsidePaise: number;
}

export interface IncomeStream {
  id: string;
  name: string;
  type: IncomeStreamType;
  defaultAmountPaise: number;
  creditDayOfMonth?: number;
  platform?: string;
  active: boolean;
  /** YYYY-MM of the last month confirmed as received */
  lastConfirmedMonth?: string;
}

export interface NotificationSettings {
  dailyReminder: boolean;
  billReminder: boolean;
  weeklySummary: boolean;
}

export interface FixedExpenseItem {
  id: string;
  name: string;
  amountPaise: number;
  icon: string;
}

export interface UserSettings {
  id: string;
  userName: string;
  currency: CurrencyCode;
  themeMode: ThemeMode;
  incomeType: IncomeType;
  defaultMonthlyIncomePaise: number;
  fixedMonthlyExpenses: FixedExpenseItem[];
  splitRatio: SplitRatio;
  onboardingCompleted: boolean;
  emergencyFundRuleEnabled: boolean;
  biometricLockEnabled: boolean;
  notifications: NotificationSettings;
  demoDataEnabled: boolean;
  enabledModules: EnabledModules;
  taxSetAsidePercent: number;
  monthlyTradingCapPaise: number;
  monthlyMaxLossPaise?: number;
  updatedAt: string;
}

export interface IncomeEntry {
  id: string;
  amountPaise: number;
  source: IncomeSource;
  streamId?: string;
  /** Stable salary vs variable gig/other */
  isStable?: boolean;
  /** ISO-8601 date string (YYYY-MM-DD) */
  date: string;
  note?: string;
  gigDetails?: GigDetails;
  splitSnapshot: SplitSnapshot;
  createdAt: string;
}

export interface Bucket {
  id: string;
  type: BucketType;
  name: string;
  color: string;
  icon: string;
  ratio: number;
}

export interface BucketTransfer {
  id: string;
  fromBucketId: string;
  toBucketId: string;
  amountPaise: number;
  /** YYYY-MM */
  monthKey: string;
  date: string;
  note?: string;
}

export interface Category {
  id: string;
  bucketId: string;
  name: string;
  icon: string;
  isCustom: boolean;
}

export interface Expense {
  id: string;
  amountPaise: number;
  bucketId: string;
  categoryId: string;
  /** ISO-8601 date string (YYYY-MM-DD) */
  date: string;
  note?: string;
  recurringId?: string;
  isVehicleCost?: boolean;
  createdAt: string;
}

export interface Goal {
  id: string;
  name: string;
  icon: string;
  targetPaise: number;
  savedPaise: number;
  /** ISO-8601 date string (YYYY-MM-DD) */
  deadline: string;
  priority: GoalPriority;
  isEmergencyFund?: boolean;
  inflationEnabled?: boolean;
  customInflationRatePercent?: number;
  isCompleted?: boolean;
  completedAt?: string;
  createdAt: string;
}

export interface GoalContribution {
  id: string;
  goalId: string;
  amountPaise: number;
  /** ISO-8601 date string (YYYY-MM-DD) */
  date: string;
  type: 'add' | 'withdraw';
  note?: string;
}

export interface RecurringExpense {
  id: string;
  template: {
    amountPaise: number;
    bucketId: string;
    categoryId: string;
    note?: string;
    name: string;
  };
  dayOfMonth: number;
  active: boolean;
  /** Last YYYY-MM posted */
  lastPostedMonth?: string;
}

export type LoanType =
  | 'home'
  | 'vehicle'
  | 'mobile'
  | 'personal'
  | 'education'
  | 'credit_card'
  | 'course'
  | 'other';

export type LoanCadence = 'monthly' | 'yearly';

export interface LoanRepaymentEntry {
  id: string;
  amountPaise: number;
  lateFeePaise?: number;
  /** ISO-8601 repay date (YYYY-MM-DD) */
  date: string;
  mode?: 'full' | 'minimum' | 'custom' | 'emi';
  note?: string;
  expenseId?: string;
}

export interface Loan {
  id: string;
  name: string;
  lender: string;
  type: LoanType;
  cadence?: LoanCadence;
  /** 1–12 when cadence is 'yearly' */
  dueMonth?: number;
  principalPaise: number;
  annualInterestRate: number;
  tenureMonths: number;
  emiPaise: number;
  dueDay: number;
  startDate: string;
  emisPaid: number;
  outstandingPaise: number;
  processingFeePaise?: number;
  prepaymentChargePercent?: number;
  /** Last YYYY-MM paid */
  lastPaidMonth?: string;
  /** Months explicitly marked as Not Paid / Skipped (YYYY-MM) */
  skippedMonths?: string[];
  /** Credit card total limit in paise (when type === 'credit_card') */
  creditLimitPaise?: number;
  /** Cumulative amount repaid in paise */
  totalRepaidPaise?: number;
  /** Most recent repayment amount in paise */
  lastPaidAmountPaise?: number;
  /** Most recent repayment date (YYYY-MM-DD) */
  lastPaidDate?: string;
  /** History of recorded repayments (newest first) */
  repaymentHistory?: LoanRepaymentEntry[];
}

export type TradeInstrument = 'stock' | 'fno' | 'crypto' | 'other';
export type TradeSide = 'buy' | 'sell';
export type TradeTag = 'intraday' | 'swing' | 'long_term';

export interface TradeEntry {
  id: string;
  /** ISO-8601 date string (YYYY-MM-DD) */
  date: string;
  instrument: TradeInstrument;
  symbol: string;
  side: TradeSide;
  quantity: number;
  entryPricePaise: number;
  exitPricePaise: number;
  chargesPaise: number;
  realizedPnlPaise: number;
  tag: TradeTag;
  notes?: string;
  createdAt: string;
}

export type HoldingType =
  | 'daily_plan'
  | 'mutual_fund_sip'
  | 'stock'
  | 'fd'
  | 'rd'
  | 'gold'
  | 'ppf'
  | 'other';

export type InvestmentCadence = 'daily' | 'monthly' | 'one_time';

export interface Holding {
  id: string;
  name: string;
  type: HoldingType;
  cadence?: InvestmentCadence;
  /** Recurring daily or monthly contribution amount in paise */
  installmentPaise?: number;
  /** Bank account, app, or platform label (e.g. HDFC Savings, SBI) */
  accountName?: string;
  investedPaise: number;
  currentValuePaise: number;
  schemeCode?: string;
  units?: number;
  sipDayOfMonth?: number;
  /** ISO-8601 date string (YYYY-MM-DD) of last logged installment */
  lastContributionDate?: string;
  /** Dates (YYYY-MM-DD) explicitly marked as Paid */
  paidDates?: string[];
  /** Dates (YYYY-MM-DD) explicitly marked as Not Paid / Skipped */
  skippedDates?: string[];
  notes?: string;
  updatedAt: string;
}

export interface AppDataSnapshot {
  version: number;
  exportedAt: string;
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
  trades?: TradeEntry[];
  holdings?: Holding[];
}
