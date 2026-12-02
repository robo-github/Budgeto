import * as SQLite from 'expo-sqlite';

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

const DB_NAME = 'budgeto.db';

interface KeyValueRow {
  id: string;
  payload: string;
}

/**
 * Relational expo-sqlite implementation of IFinanceRepository for native offline storage.
 */
export class SqliteFinanceRepository implements IFinanceRepository {
  private db: SQLite.SQLiteDatabase | null = null;
  private initialized = false;

  private async getDb(): Promise<SQLite.SQLiteDatabase> {
    if (!this.db) {
      this.db = await SQLite.openDatabaseAsync(DB_NAME);
    }
    return this.db;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    const db = await this.getDb();

    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS settings (
        id TEXT PRIMARY KEY NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS buckets (
        id TEXT PRIMARY KEY NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS income_streams (
        id TEXT PRIMARY KEY NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS incomes (
        id TEXT PRIMARY KEY NOT NULL,
        date TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS expenses (
        id TEXT PRIMARY KEY NOT NULL,
        date TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS bucket_transfers (
        id TEXT PRIMARY KEY NOT NULL,
        date TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS goals (
        id TEXT PRIMARY KEY NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS goal_contributions (
        id TEXT PRIMARY KEY NOT NULL,
        goal_id TEXT NOT NULL,
        date TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS recurring_expenses (
        id TEXT PRIMARY KEY NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS loans (
        id TEXT PRIMARY KEY NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS trades (
        id TEXT PRIMARY KEY NOT NULL,
        date TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS holdings (
        id TEXT PRIMARY KEY NOT NULL,
        payload TEXT NOT NULL
      );
    `);

    const existing = await db.getFirstAsync<KeyValueRow>(
      'SELECT id, payload FROM settings LIMIT 1'
    );
    if (!existing) {
      await this.importSnapshot(createEmptySnapshot());
    }
    this.initialized = true;
  }

  async loadSnapshot(): Promise<AppDataSnapshot> {
    await this.initialize();
    const db = await this.getDb();

    const settingsRow = await db.getFirstAsync<KeyValueRow>(
      'SELECT id, payload FROM settings LIMIT 1'
    );
    const bucketRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM buckets'
    );
    const categoryRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM categories'
    );
    const streamRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM income_streams'
    );
    const incomeRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM incomes ORDER BY date DESC'
    );
    const expenseRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM expenses ORDER BY date DESC'
    );
    const transferRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM bucket_transfers ORDER BY date DESC'
    );
    const goalRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM goals'
    );
    const contributionRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM goal_contributions ORDER BY date DESC'
    );
    const recurringRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM recurring_expenses'
    );
    const loanRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM loans'
    );
    const tradeRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM trades ORDER BY date DESC'
    );
    const holdingRows = await db.getAllAsync<KeyValueRow>(
      'SELECT id, payload FROM holdings'
    );

    return normalizeSnapshot({
      settings: settingsRow
        ? (JSON.parse(settingsRow.payload) as UserSettings)
        : undefined,
      buckets:
        bucketRows.length > 0
          ? bucketRows.map((r) => JSON.parse(r.payload) as Bucket)
          : undefined,
      categories:
        categoryRows.length > 0
          ? categoryRows.map((r) => JSON.parse(r.payload) as Category)
          : undefined,
      incomeStreams: streamRows.map((r) => JSON.parse(r.payload) as IncomeStream),
      incomes: incomeRows.map((r) => JSON.parse(r.payload) as IncomeEntry),
      expenses: expenseRows.map((r) => JSON.parse(r.payload) as Expense),
      bucketTransfers: transferRows.map(
        (r) => JSON.parse(r.payload) as BucketTransfer
      ),
      goals: goalRows.map((r) => JSON.parse(r.payload) as Goal),
      goalContributions: contributionRows.map(
        (r) => JSON.parse(r.payload) as GoalContribution
      ),
      recurringExpenses: recurringRows.map(
        (r) => JSON.parse(r.payload) as RecurringExpense
      ),
      loans: loanRows.map((r) => JSON.parse(r.payload) as Loan),
      trades: tradeRows.map((r) => JSON.parse(r.payload) as TradeEntry),
      holdings: holdingRows.map((r) => JSON.parse(r.payload) as Holding),
    });
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO settings (id, payload) VALUES (?, ?)',
      [settings.id, JSON.stringify(settings)]
    );
  }

  async saveBuckets(buckets: Bucket[]): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM buckets');
      for (const bucket of buckets) {
        await db.runAsync(
          'INSERT INTO buckets (id, payload) VALUES (?, ?)',
          [bucket.id, JSON.stringify(bucket)]
        );
      }
    });
  }

  async upsertCategory(category: Category): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO categories (id, payload) VALUES (?, ?)',
      [category.id, JSON.stringify(category)]
    );
  }

  async deleteCategory(categoryId: string): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync('DELETE FROM categories WHERE id = ?', [categoryId]);
  }

  async upsertIncomeStream(stream: IncomeStream): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO income_streams (id, payload) VALUES (?, ?)',
      [stream.id, JSON.stringify(stream)]
    );
  }

  async deleteIncomeStream(streamId: string): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync('DELETE FROM income_streams WHERE id = ?', [streamId]);
  }

  async addIncome(entry: IncomeEntry): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO incomes (id, date, payload) VALUES (?, ?, ?)',
      [entry.id, entry.date, JSON.stringify(entry)]
    );
  }

  async addExpense(expense: Expense): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO expenses (id, date, payload) VALUES (?, ?, ?)',
      [expense.id, expense.date, JSON.stringify(expense)]
    );
  }

  async updateExpense(expense: Expense): Promise<void> {
    await this.addExpense(expense);
  }

  async deleteExpense(expenseId: string): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync('DELETE FROM expenses WHERE id = ?', [expenseId]);
  }

  async addBucketTransfer(transfer: BucketTransfer): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO bucket_transfers (id, date, payload) VALUES (?, ?, ?)',
      [transfer.id, transfer.date, JSON.stringify(transfer)]
    );
  }

  async upsertGoal(goal: Goal): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO goals (id, payload) VALUES (?, ?)',
      [goal.id, JSON.stringify(goal)]
    );
  }

  async deleteGoal(goalId: string): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM goals WHERE id = ?', [goalId]);
      await db.runAsync('DELETE FROM goal_contributions WHERE goal_id = ?', [
        goalId,
      ]);
    });
  }

  async addGoalContribution(contribution: GoalContribution): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO goal_contributions (id, goal_id, date, payload) VALUES (?, ?, ?, ?)',
      [
        contribution.id,
        contribution.goalId,
        contribution.date,
        JSON.stringify(contribution),
      ]
    );
  }

  async upsertRecurringExpense(recurring: RecurringExpense): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO recurring_expenses (id, payload) VALUES (?, ?)',
      [recurring.id, JSON.stringify(recurring)]
    );
  }

  async deleteRecurringExpense(recurringId: string): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync('DELETE FROM recurring_expenses WHERE id = ?', [
      recurringId,
    ]);
  }

  async upsertLoan(loan: Loan): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO loans (id, payload) VALUES (?, ?)',
      [loan.id, JSON.stringify(loan)]
    );
  }

  async deleteLoan(loanId: string): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync('DELETE FROM loans WHERE id = ?', [loanId]);
  }

  async upsertTrade(trade: TradeEntry): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO trades (id, date, payload) VALUES (?, ?, ?)',
      [trade.id, trade.date, JSON.stringify(trade)]
    );
  }

  async deleteTrade(tradeId: string): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync('DELETE FROM trades WHERE id = ?', [tradeId]);
  }

  async upsertHolding(holding: Holding): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO holdings (id, payload) VALUES (?, ?)',
      [holding.id, JSON.stringify(holding)]
    );
  }

  async deleteHolding(holdingId: string): Promise<void> {
    await this.initialize();
    const db = await this.getDb();
    await db.runAsync('DELETE FROM holdings WHERE id = ?', [holdingId]);
  }

  async importSnapshot(rawSnapshot: AppDataSnapshot): Promise<void> {
    const snapshot = normalizeSnapshot(rawSnapshot);
    const db = await this.getDb();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM settings');
      await db.runAsync('DELETE FROM buckets');
      await db.runAsync('DELETE FROM categories');
      await db.runAsync('DELETE FROM income_streams');
      await db.runAsync('DELETE FROM incomes');
      await db.runAsync('DELETE FROM expenses');
      await db.runAsync('DELETE FROM bucket_transfers');
      await db.runAsync('DELETE FROM goals');
      await db.runAsync('DELETE FROM goal_contributions');
      await db.runAsync('DELETE FROM recurring_expenses');
      await db.runAsync('DELETE FROM loans');
      await db.runAsync('DELETE FROM trades');
      await db.runAsync('DELETE FROM holdings');

      await db.runAsync('INSERT INTO settings (id, payload) VALUES (?, ?)', [
        snapshot.settings.id,
        JSON.stringify(snapshot.settings),
      ]);

      for (const bucket of snapshot.buckets) {
        await db.runAsync('INSERT INTO buckets (id, payload) VALUES (?, ?)', [
          bucket.id,
          JSON.stringify(bucket),
        ]);
      }
      for (const category of snapshot.categories) {
        await db.runAsync(
          'INSERT INTO categories (id, payload) VALUES (?, ?)',
          [category.id, JSON.stringify(category)]
        );
      }
      for (const stream of snapshot.incomeStreams) {
        await db.runAsync(
          'INSERT INTO income_streams (id, payload) VALUES (?, ?)',
          [stream.id, JSON.stringify(stream)]
        );
      }
      for (const income of snapshot.incomes) {
        await db.runAsync(
          'INSERT INTO incomes (id, date, payload) VALUES (?, ?, ?)',
          [income.id, income.date, JSON.stringify(income)]
        );
      }
      for (const expense of snapshot.expenses) {
        await db.runAsync(
          'INSERT INTO expenses (id, date, payload) VALUES (?, ?, ?)',
          [expense.id, expense.date, JSON.stringify(expense)]
        );
      }
      for (const transfer of snapshot.bucketTransfers) {
        await db.runAsync(
          'INSERT INTO bucket_transfers (id, date, payload) VALUES (?, ?, ?)',
          [transfer.id, transfer.date, JSON.stringify(transfer)]
        );
      }
      for (const goal of snapshot.goals) {
        await db.runAsync('INSERT INTO goals (id, payload) VALUES (?, ?)', [
          goal.id,
          JSON.stringify(goal),
        ]);
      }
      for (const contribution of snapshot.goalContributions) {
        await db.runAsync(
          'INSERT INTO goal_contributions (id, goal_id, date, payload) VALUES (?, ?, ?, ?)',
          [
            contribution.id,
            contribution.goalId,
            contribution.date,
            JSON.stringify(contribution),
          ]
        );
      }
      for (const recurring of snapshot.recurringExpenses) {
        await db.runAsync(
          'INSERT INTO recurring_expenses (id, payload) VALUES (?, ?)',
          [recurring.id, JSON.stringify(recurring)]
        );
      }
      for (const loan of snapshot.loans) {
        await db.runAsync('INSERT INTO loans (id, payload) VALUES (?, ?)', [
          loan.id,
          JSON.stringify(loan),
        ]);
      }
      for (const trade of snapshot.trades ?? []) {
        await db.runAsync(
          'INSERT INTO trades (id, date, payload) VALUES (?, ?, ?)',
          [trade.id, trade.date, JSON.stringify(trade)]
        );
      }
      for (const holding of snapshot.holdings ?? []) {
        await db.runAsync('INSERT INTO holdings (id, payload) VALUES (?, ?)', [
          holding.id,
          JSON.stringify(holding),
        ]);
      }
    });
  }

  async resetAll(): Promise<void> {
    await this.initialize();
    await this.importSnapshot(createEmptySnapshot());
  }
}
