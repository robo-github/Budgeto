import { IncomeStream, Loan, UserSettings } from '@/types';

import { BucketSummary } from './buckets';

export type QuickActionKind =
  | 'add_income'
  | 'add_expense'
  | 'add_gig'
  | 'add_trade'
  | 'pay_emi';

/**
 * Filters buckets so users only see EMIs when they have active loans/activity,
 * and only see Trading Capital when Trading is enabled or funded.
 */
export function filterVisibleBucketSummaries(params: {
  summaries: BucketSummary[];
  loans: Loan[];
  settings: UserSettings;
}): BucketSummary[] {
  const { summaries, loans, settings } = params;
  const hasLoans = loans.length > 0;
  const tradingEnabled = settings.enabledModules?.trading ?? false;

  return summaries.filter((b) => {
    if (b.type === 'emis') {
      return hasLoans || b.allocatedPaise > 0 || b.spentPaise > 0;
    }
    if (b.type === 'trading') {
      return tradingEnabled || b.allocatedPaise > 0 || b.spentPaise > 0;
    }
    return true;
  });
}

/**
 * Determines which quick actions appear in the floating "+" menu based on the
 * user's enabled modules, income streams, and active loans.
 */
export function getVisibleQuickActions(params: {
  settings: UserSettings;
  incomeStreams: IncomeStream[];
  loans: Loan[];
}): QuickActionKind[] {
  const { settings, incomeStreams, loans } = params;
  const actions: QuickActionKind[] = ['add_income', 'add_expense'];

  const hasGigStream = incomeStreams.some((s) => s.active && s.type === 'gig');
  if (settings.enabledModules?.gigWork || hasGigStream) {
    actions.push('add_gig');
  }

  const hasTradingStream = incomeStreams.some(
    (s) => s.active && s.type === 'trading'
  );
  if (settings.enabledModules?.trading || hasTradingStream) {
    actions.push('add_trade');
  }

  if (loans.some((l) => l.outstandingPaise > 0)) {
    actions.push('pay_emi');
  }

  return actions;
}

