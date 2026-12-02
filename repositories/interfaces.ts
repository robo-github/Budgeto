import {
  AppDataSnapshot,
  Bucket,
  BucketTransfer,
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

/**
 * Storage abstraction enabling seamless Phase 2 swap from local SQLite/storage
 * to a Node/Express + MongoDB REST API without modifying UI or store consumers.
 */
export interface IFinanceRepository {
  initialize(): Promise<void>;
  loadSnapshot(): Promise<AppDataSnapshot>;
  saveSettings(settings: UserSettings): Promise<void>;
  saveBuckets(buckets: Bucket[]): Promise<void>;
  upsertCategory(category: Category): Promise<void>;
  deleteCategory(categoryId: string): Promise<void>;
  upsertIncomeStream(stream: IncomeStream): Promise<void>;
  deleteIncomeStream(streamId: string): Promise<void>;
  addIncome(entry: IncomeEntry): Promise<void>;
  addExpense(expense: Expense): Promise<void>;
  updateExpense(expense: Expense): Promise<void>;
  deleteExpense(expenseId: string): Promise<void>;
  addBucketTransfer(transfer: BucketTransfer): Promise<void>;
  upsertGoal(goal: Goal): Promise<void>;
  deleteGoal(goalId: string): Promise<void>;
  addGoalContribution(contribution: GoalContribution): Promise<void>;
  upsertRecurringExpense(recurring: RecurringExpense): Promise<void>;
  deleteRecurringExpense(recurringId: string): Promise<void>;
  upsertLoan(loan: Loan): Promise<void>;
  deleteLoan(loanId: string): Promise<void>;
  upsertTrade(trade: TradeEntry): Promise<void>;
  deleteTrade(tradeId: string): Promise<void>;
  upsertHolding(holding: Holding): Promise<void>;
  deleteHolding(holdingId: string): Promise<void>;
  importSnapshot(snapshot: AppDataSnapshot): Promise<void>;
  resetAll(): Promise<void>;
}
