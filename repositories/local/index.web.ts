import { IFinanceRepository } from '../interfaces';
import { AsyncStorageFinanceRepository } from './AsyncStorageFinanceRepository';

let instance: IFinanceRepository | null = null;

/**
 * Web local repository implementation backed by AsyncStorage so Web bundles
 * avoid pulling in expo-sqlite WASM workers.
 */
export async function getLocalFinanceRepository(): Promise<IFinanceRepository> {
  if (instance) {
    return instance;
  }

  const repo = new AsyncStorageFinanceRepository();
  await repo.initialize();
  instance = repo;
  return repo;
}

