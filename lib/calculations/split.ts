import { HIGH_DEBT_LOAD_THRESHOLD } from '@/lib/constants';
import { formatCurrency } from '@/lib/formatters';
import { SplitRatio, SplitSnapshot } from '@/types';

export interface SmartRatioSuggestion {
  ratio: SplitRatio;
  needsPercent: number;
  reason: string;
}

export interface SmartSplitInput {
  amountPaise: number;
  ratio: SplitRatio;
  isVariableIncome?: boolean;
  taxSetAsidePercent?: number;
  emisDueRemainingPaise?: number;
  needsTargetRemainingPaise?: number;
  emergencyFundRemainingPaise?: number;
}

export interface EmiFundingStatus {
  totalEmiDuePaise: number;
  emiFundedPaise: number;
  neededPaise: number;
  fundedPercent: number;
  debtToIncomeRatio: number;
  highDebtLoad: boolean;
  message: string;
}

/**
 * Checks that a split ratio uses valid non-negative percentages totaling exactly 100.
 */
export function isValidSplitRatio(ratio: SplitRatio): boolean {
  const { needs, wants, savings } = ratio;
  if (
    !Number.isFinite(needs) ||
    !Number.isFinite(wants) ||
    !Number.isFinite(savings)
  ) {
    return false;
  }
  if (needs < 0 || wants < 0 || savings < 0) {
    return false;
  }
  return Math.round(needs + wants + savings) === 100;
}

/**
 * Simple ratio split across Needs, Wants, and Savings.
 * Rounding rule: Needs and Wants are rounded; Savings receives the exact remainder
 * so the three parts always sum strictly to amountPaise.
 */
export function calculateSplit(
  amountPaise: number,
  ratio: SplitRatio
): SplitSnapshot {
  if (!Number.isFinite(amountPaise) || amountPaise < 0) {
    throw new Error('Income amount must be non-negative');
  }
  if (!isValidSplitRatio(ratio)) {
    throw new Error('Split ratio percentages must sum to 100');
  }

  const safeAmount = Math.round(amountPaise);
  let needsPaise = Math.round((safeAmount * ratio.needs) / 100);
  let wantsPaise = Math.round((safeAmount * ratio.wants) / 100);
  let savingsPaise = safeAmount - needsPaise - wantsPaise;

  if (savingsPaise < 0) {
    const deficit = -savingsPaise;
    savingsPaise = 0;
    if (wantsPaise >= deficit) {
      wantsPaise -= deficit;
    } else {
      const remainingDeficit = deficit - wantsPaise;
      wantsPaise = 0;
      needsPaise = Math.max(0, needsPaise - remainingDeficit);
    }
  }

  return {
    emisPaise: 0,
    needsPaise,
    wantsPaise,
    savingsPaise,
    emergencyFundPaise: 0,
    taxReservePaise: 0,
    tradingPaise: 0,
    ratio: { ...ratio },
    mode: 'simple',
  };
}

/**
 * Section 11.2 Smart Split Order:
 * 0. Optional tax set-aside on variable income
 * 1. Reserve EMIs due this month
 * 2. Reserve remaining essential fixed Needs
 * 3. Reserve Emergency Fund contribution until target is reached (routed to Savings)
 * 4. Split remaining amount using chosen ratio (giving rounding remainder to Savings)
 *
 * Invariant: emisPaise + needsPaise + wantsPaise + savingsPaise + taxReservePaise + tradingPaise === amountPaise
 */
export function calculateSmartSplit(input: SmartSplitInput): SplitSnapshot {
  const {
    amountPaise,
    ratio,
    isVariableIncome = false,
    taxSetAsidePercent = 0,
    emisDueRemainingPaise = 0,
    needsTargetRemainingPaise = 0,
    emergencyFundRemainingPaise = 0,
  } = input;

  if (!Number.isFinite(amountPaise) || amountPaise < 0) {
    throw new Error('Income amount must be non-negative');
  }
  if (!isValidSplitRatio(ratio)) {
    throw new Error('Split ratio percentages must sum to 100');
  }

  const safeAmount = Math.round(amountPaise);
  let remaining = safeAmount;

  // Step 0: Optional tax set-aside on variable income
  const safeTaxPct =
    isVariableIncome && taxSetAsidePercent > 0
      ? Math.min(50, Math.max(0, taxSetAsidePercent))
      : 0;
  const taxReservePaise =
    safeTaxPct > 0 ? Math.round((safeAmount * safeTaxPct) / 100) : 0;
  remaining -= taxReservePaise;

  // Step 1: Reserve EMIs due this month first
  const emisPaise = Math.min(
    remaining,
    Math.max(0, Math.round(emisDueRemainingPaise))
  );
  remaining -= emisPaise;

  // Step 2: Reserve fixed Needs essentials
  const explicitNeedsPaise = Math.min(
    remaining,
    Math.max(0, Math.round(needsTargetRemainingPaise))
  );
  remaining -= explicitNeedsPaise;

  // Step 3: Emergency fund contribution until target is reached
  const emergencyFundPaise = Math.min(
    remaining,
    Math.max(0, Math.round(emergencyFundRemainingPaise))
  );
  remaining -= emergencyFundPaise;

  // Step 4: Split remaining amount using chosen ratio
  let extraNeedsPaise = 0;
  let wantsPaise = 0;
  let extraSavingsPaise = 0;

  if (remaining > 0) {
    if (needsTargetRemainingPaise > 0) {
      // Essentials already explicitly reserved in Step 2; split remainder across Wants & Savings
      const wsTotal = ratio.wants + ratio.savings;
      if (wsTotal <= 0) {
        extraSavingsPaise = remaining;
      } else {
        wantsPaise = Math.round((remaining * ratio.wants) / wsTotal);
        wantsPaise = Math.min(remaining, Math.max(0, wantsPaise));
        extraSavingsPaise = remaining - wantsPaise;
      }
    } else {
      const remSplit = calculateSplit(remaining, ratio);
      extraNeedsPaise = remSplit.needsPaise;
      wantsPaise = remSplit.wantsPaise;
      extraSavingsPaise = remSplit.savingsPaise;
    }
  }

  const needsPaise = explicitNeedsPaise + extraNeedsPaise;
  const savingsPaise = emergencyFundPaise + extraSavingsPaise;

  return {
    emisPaise,
    needsPaise,
    wantsPaise,
    savingsPaise,
    emergencyFundPaise,
    taxReservePaise,
    tradingPaise: 0,
    ratio: { ...ratio },
    mode: 'smart',
  };
}

/**
 * Computes EMI funding progress and high-debt-load status (> 40% of stable income).
 */
export function getEmiFundingStatus(params: {
  totalEmiDuePaise: number;
  emiFundedPaise: number;
  stableIncomePaise: number;
  nextDueDateLabel?: string;
}): EmiFundingStatus {
  const totalEmiDuePaise = Math.max(0, Math.round(params.totalEmiDuePaise));
  const emiFundedPaise = Math.max(0, Math.round(params.emiFundedPaise));
  const neededPaise = Math.max(0, totalEmiDuePaise - emiFundedPaise);

  const fundedPercent =
    totalEmiDuePaise <= 0
      ? 100
      : Math.min(100, Math.round((emiFundedPaise / totalEmiDuePaise) * 100));

  const debtToIncomeRatio =
    params.stableIncomePaise > 0
      ? totalEmiDuePaise / params.stableIncomePaise
      : 0;

  const highDebtLoad =
    params.stableIncomePaise > 0 &&
    debtToIncomeRatio > HIGH_DEBT_LOAD_THRESHOLD;

  let message = 'No EMIs due this month';
  if (totalEmiDuePaise > 0) {
    if (neededPaise === 0) {
      message = 'EMIs 100% funded for this month';
    } else {
      const dueSuffix = params.nextDueDateLabel
        ? ` before ${params.nextDueDateLabel}`
        : '';
      message = `EMIs funded ${fundedPercent}%: ${formatCurrency(
        neededPaise
      )} still needed${dueSuffix}`;
    }
  }

  return {
    totalEmiDuePaise,
    emiFundedPaise,
    neededPaise,
    fundedPercent,
    debtToIncomeRatio,
    highDebtLoad,
    message,
  };
}

/**
 * Adjusts a custom 3-bucket ratio when one slider moves so the three values always sum to 100.
 */
export function rebalanceCustomRatio(
  current: SplitRatio,
  changedKey: keyof SplitRatio,
  rawNextValue: number
): SplitRatio {
  const nextVal = Math.max(0, Math.min(100, Math.round(rawNextValue)));
  const remaining = 100 - nextVal;

  const otherKeys = (['needs', 'wants', 'savings'] as const).filter(
    (k) => k !== changedKey
  );
  const firstOther = otherKeys[0]!;
  const secondOther = otherKeys[1]!;

  const currentOtherTotal = current[firstOther] + current[secondOther];

  let firstVal: number;
  let secondVal: number;

  if (currentOtherTotal <= 0) {
    firstVal = Math.floor(remaining / 2);
    secondVal = remaining - firstVal;
  } else {
    firstVal = Math.round((current[firstOther] / currentOtherTotal) * remaining);
    firstVal = Math.max(0, Math.min(remaining, firstVal));
    secondVal = remaining - firstVal;
  }

  return {
    ...current,
    [changedKey]: nextVal,
    [firstOther]: firstVal,
    [secondOther]: secondVal,
  };
}

/**
 * Calculates fixed needs as a rounded percentage of monthly income.
 */
export function calculateNeedsPercentage(
  incomePaise: number,
  fixedNeedsPaise: number
): number {
  if (incomePaise <= 0 || fixedNeedsPaise <= 0) {
    return 0;
  }
  return Math.round((fixedNeedsPaise / incomePaise) * 100);
}

/**
 * Suggests an adjusted ratio when fixed monthly essentials already exceed 50% of income.
 * Returns null if 50/30/20 already fits comfortably.
 */
export function suggestSmartRatio(
  incomePaise: number,
  fixedNeedsPaise: number,
  cashOnHandPaise = 0
): SmartRatioSuggestion | null {
  const effectiveFundsPaise =
    Math.max(0, incomePaise) + Math.max(0, cashOnHandPaise);
  if (effectiveFundsPaise <= 0 || fixedNeedsPaise <= 0) {
    return null;
  }

  const rawPercent = (fixedNeedsPaise / effectiveFundsPaise) * 100;
  if (rawPercent <= 50) {
    return null;
  }

  const needsPercent = Math.round(rawPercent);
  const suggestedNeeds =
    rawPercent <= 80
      ? Math.min(80, Math.ceil(rawPercent / 5) * 5)
      : Math.min(90, Math.ceil(rawPercent));

  const leftover = 100 - suggestedNeeds;
  let suggestedSavings: number;
  if (leftover >= 30) {
    suggestedSavings = 20;
  } else if (leftover >= 15) {
    suggestedSavings = 10;
  } else {
    suggestedSavings = Math.floor(leftover / 2);
  }
  const suggestedWants = Math.max(0, leftover - suggestedSavings);

  let reason: string;
  if (fixedNeedsPaise > effectiveFundsPaise) {
    reason = `Your EMIs & fixed bills (${formatCurrency(fixedNeedsPaise)}) are higher than your current ${formatCurrency(effectiveFundsPaise)} funds. Use ${suggestedNeeds}/${suggestedWants}/${suggestedSavings} — Smart Split protects EMIs first and splits any extra savings or extra income you add.`;
  } else if (cashOnHandPaise > 0 && fixedNeedsPaise > incomePaise) {
    reason = `With your starting savings (${formatCurrency(cashOnHandPaise)}) + income (${formatCurrency(incomePaise)}), essentials are ${needsPercent}% of ${formatCurrency(effectiveFundsPaise)}. A ${suggestedNeeds}/${suggestedWants}/${suggestedSavings} split protects EMIs first while saving ${suggestedSavings}%.`;
  } else {
    reason = `Your fixed essentials are already ${needsPercent}% of your available funds, so giving Needs ${suggestedNeeds}% keeps your budget realistic while protecting ${suggestedSavings}% for savings.`;
  }

  return {
    ratio: {
      needs: suggestedNeeds,
      wants: suggestedWants,
      savings: suggestedSavings,
    },
    needsPercent,
    reason,
  };
}
