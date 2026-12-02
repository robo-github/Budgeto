import { Holding } from '@/types';

import { getCurrencyRates } from './frankfurter';
import { getMutualFundHistory } from './mfapi';
import { getIndiaCpiInflation } from './worldBank';

/**
 * Silently refreshes any expired (stale) cached API datasets when app opens/foregrounds.
 * Completely offline-safe: never throws and never calls external APIs if caches are still fresh.
 */
export async function refreshStaleApiDataInBackground(
  holdings: Holding[] = []
): Promise<void> {
  try {
    const schemeCodes = Array.from(
      new Set(
        holdings
          .map((h) => (h.schemeCode ? Number.parseInt(h.schemeCode, 10) : NaN))
          .filter((code) => Number.isInteger(code) && code > 0)
      )
    ).slice(0, 5);

    await Promise.allSettled([
      getIndiaCpiInflation({ forceRefresh: false }),
      getCurrencyRates({ forceRefresh: false }),
      ...schemeCodes.map((code) =>
        getMutualFundHistory(code, { forceRefresh: false })
      ),
    ]);
  } catch {
    // Background refresh must never interrupt user experience offline
  }
}

