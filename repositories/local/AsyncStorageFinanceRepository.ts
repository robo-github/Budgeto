import AsyncStorage from '@react-native-async-storage/async-storage';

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

import { IFinanceRepository } from '../interfaces';
import { createEmptySnapshot, normalizeSnapshot } from '../seed';

const STORAGE_KEY = 'budgeto_app_snapshot_v1';

export class AsyncStorageFinanceRepository implements IFinanceRepository {
  private cache: AppDataSnapshot | null = null;

  async initialize(): Promise<void> {
    if (this.cache) return;
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createEmptySnapshot();
      this.cache = initial;
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<AppDataSnapshot>;
      this.cache = normalizeSnapshot(parsed);
    } catch {
      const fallback = createEmptySnapshot();
      this.cache = fallback;
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
    }
  }

  private async ensureCache(): Promise<AppDataSnapshot> {
    if (!this.cache) {
      await this.initialize();
    }
    return this.cache!;
  }

  private async persist(next: AppDataSnapshot): Promise<void> {
    this.cache = next;
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  async loadSnapshot(): Promise<AppDataSnapshot> {
    const snap = await this.ensureCache();
    return JSON.parse(JSON.stringify(snap)) as AppDataSnapshot;
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({ ...snap, settings });
  }

  async saveBuckets(buckets: Bucket[]): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({ ...snap, buckets });
  }

  async upsertCategory(category: Category): Promise<void> {
    const snap = await this.ensureCache();
    const exists = snap.categories.some((c) => c.id === category.id);
    const categories = exists
      ? snap.categories.map((c) => (c.id === category.id ? category : c))
      : [...snap.categories, category];
    await this.persist({ ...snap, categories });
  }

  async deleteCategory(categoryId: string): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      categories: snap.categories.filter((c) => c.id !== categoryId),
    });
  }

  async upsertIncomeStream(stream: IncomeStream): Promise<void> {
    const snap = await this.ensureCache();
    const exists = snap.incomeStreams.some((s) => s.id === stream.id);
    const incomeStreams = exists
      ? snap.incomeStreams.map((s) => (s.id === stream.id ? stream : s))
      : [...snap.incomeStreams, stream];
    await this.persist({ ...snap, incomeStreams });
  }

  async deleteIncomeStream(streamId: string): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      incomeStreams: snap.incomeStreams.filter((s) => s.id !== streamId),
    });
  }

  async addIncome(entry: IncomeEntry): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({ ...snap, incomes: [entry, ...snap.incomes] });
  }

  async addExpense(expense: Expense): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({ ...snap, expenses: [expense, ...snap.expenses] });
  }

  async updateExpense(expense: Expense): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      expenses: snap.expenses.map((e) => (e.id === expense.id ? expense : e)),
    });
  }

  async deleteExpense(expenseId: string): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      expenses: snap.expenses.filter((e) => e.id !== expenseId),
    });
  }

  async addBucketTransfer(transfer: BucketTransfer): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      bucketTransfers: [transfer, ...snap.bucketTransfers],
    });
  }

  async upsertGoal(goal: Goal): Promise<void> {
    const snap = await this.ensureCache();
    const exists = snap.goals.some((g) => g.id === goal.id);
    const goals = exists
      ? snap.goals.map((g) => (g.id === goal.id ? goal : g))
      : [...snap.goals, goal];
    await this.persist({ ...snap, goals });
  }

  async deleteGoal(goalId: string): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      goals: snap.goals.filter((g) => g.id !== goalId),
      goalContributions: snap.goalContributions.filter((c) => c.goalId !== goalId),
    });
  }

  async addGoalContribution(contribution: GoalContribution): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      goalContributions: [contribution, ...snap.goalContributions],
    });
  }

  async upsertRecurringExpense(recurring: RecurringExpense): Promise<void> {
    const snap = await this.ensureCache();
    const exists = snap.recurringExpenses.some((r) => r.id === recurring.id);
    const recurringExpenses = exists
      ? snap.recurringExpenses.map((r) =>
          r.id === recurring.id ? recurring : r
        )
      : [...snap.recurringExpenses, recurring];
    await this.persist({ ...snap, recurringExpenses });
  }

  async deleteRecurringExpense(recurringId: string): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      recurringExpenses: snap.recurringExpenses.filter(
        (r) => r.id !== recurringId
      ),
    });
  }

  async upsertLoan(loan: Loan): Promise<void> {
    const snap = await this.ensureCache();
    const exists = snap.loans.some((l) => l.id === loan.id);
    const loans = exists
      ? snap.loans.map((l) => (l.id === loan.id ? loan : l))
      : [...snap.loans, loan];
    await this.persist({ ...snap, loans });
  }

  async deleteLoan(loanId: string): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      loans: snap.loans.filter((l) => l.id !== loanId),
    });
  }

  async upsertTrade(trade: TradeEntry): Promise<void> {
    const snap = await this.ensureCache();
    const list = snap.trades ?? [];
    const exists = list.some((t) => t.id === trade.id);
    const trades = exists
      ? list.map((t) => (t.id === trade.id ? trade : t))
      : [trade, ...list];
    await this.persist({ ...snap, trades });
  }

  async deleteTrade(tradeId: string): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      trades: (snap.trades ?? []).filter((t) => t.id !== tradeId),
    });
  }

  async upsertHolding(holding: Holding): Promise<void> {
    const snap = await this.ensureCache();
    const list = snap.holdings ?? [];
    const exists = list.some((h) => h.id === holding.id);
    const holdings = exists
      ? list.map((h) => (h.id === holding.id ? holding : h))
      : [holding, ...list];
    await this.persist({ ...snap, holdings });
  }

  async deleteHolding(holdingId: string): Promise<void> {
    const snap = await this.ensureCache();
    await this.persist({
      ...snap,
      holdings: (snap.holdings ?? []).filter((h) => h.id !== holdingId),
    });
  }

  async importSnapshot(snapshot: AppDataSnapshot): Promise<void> {
    await this.persist(normalizeSnapshot(snapshot));
  }

  async resetAll(): Promise<void> {
    await this.persist(createEmptySnapshot());
  }
}
