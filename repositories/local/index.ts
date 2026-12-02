import { IFinanceRepository } from '../interfaces';
import { AsyncStorageFinanceRepository } from './AsyncStorageFinanceRepository';
import { SqliteFinanceRepository } from './SqliteFinanceRepository';

let instance: IFinanceRepository | null = null;

/**
 * Native (iOS/Android) local repository backed by expo-sqlite with an
 * AsyncStorage fallback if SQLite initialization fails.
 */
export async function getLocalFinanceRepository(): Promise<IFinanceRepository> {
  if (instance) {
    return instance;
  }

  try {
    const sqliteRepo = new SqliteFinanceRepository();
    await sqliteRepo.initialize();
    instance = sqliteRepo;
    return sqliteRepo;
  } catch {
    const fallbackRepo = new AsyncStorageFinanceRepository();
    await fallbackRepo.initialize();
    instance = fallbackRepo;
    return fallbackRepo;
  }
}
