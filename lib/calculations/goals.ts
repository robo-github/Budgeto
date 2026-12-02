import { DEFAULT_INDIA_INFLATION_PERCENT } from '@/lib/api/config';
import { Goal, GoalPriority, Loan, UserSettings } from '@/types';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const DAYS_PER_YEAR = 365.25;

export interface InflationAdjustedGoalResult {
  targetTodayPaise: number;
  yearsRemaining: number;
  monthsRemaining: number;
  effectiveRatePercent: number;
  futureTargetPaise: number;
  inflationPremiumPaise: number;
  shortfallPaise: number;
  baselineMonthlySavingPaise: number;
  adjustedMonthlySavingPaise: number;
}

export interface GoalAllocationItem {
  goalId: string;
  goalName: string;
  amountPaise: number;
}

export interface PriorityAllocationResult {
  allocations: GoalAllocationItem[];
  totalAllocatedPaise: number;
  unallocatedPaise: number;
}

const PRIORITY_RANK: Record<GoalPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

/**
 * 3-Month Emergency Fund Rule:
 * 3 x (monthly fixed Needs + monthly active EMIs).
 * Falls back to 3 x (default monthly income x Needs split %) if no fixed items/EMIs exist yet.
 */
export function computeEmergencyFundTargetPaise(params: {
  settings: UserSettings;
  loans: Loan[];
}): number {
  const { settings, loans } = params;

  const fixedNeedsPaise = settings.fixedMonthlyExpenses.reduce(
    (sum, item) => sum + Math.max(0, item.amountPaise),
    0
  );
  const activeEmisPaise = loans
    .filter((loan) => loan.outstandingPaise > 0)
    .reduce((sum, loan) => sum + Math.max(0, loan.emiPaise), 0);

  const monthlyEssentialPaise =
    fixedNeedsPaise + activeEmisPaise > 0
      ? fixedNeedsPaise + activeEmisPaise
      : Math.round(
          (Math.max(0, settings.defaultMonthlyIncomePaise) *
            settings.splitRatio.needs) /
            100
        );

  return Math.max(0, monthlyEssentialPaise * 3);
}

/**
 * Computes deadline cost with optional CPI inflation compounding:
 *   estimatedCostOnDeadline = targetToday * (1 + r)^years
 */
export function calculateInflationAdjustedGoal(params: {
  targetPaise: number;
  savedPaise: number;
  deadlineIso: string;
  inflationEnabled: boolean;
  annualInflationPercent?: number;
  now?: Date;
}): InflationAdjustedGoalResult {
  const {
    targetPaise,
    savedPaise,
    deadlineIso,
    inflationEnabled,
    annualInflationPercent = DEFAULT_INDIA_INFLATION_PERCENT,
    now = new Date(),
  } = params;

  const targetTodayPaise = Math.max(0, Math.round(targetPaise));
  const safeSaved = Math.max(0, Math.round(savedPaise));
  const nowStartMs = Date.UTC(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const deadlineMs = Date.parse(deadlineIso);

  const daysRemaining = Number.isFinite(deadlineMs)
    ? Math.max(0, (deadlineMs - nowStartMs) / MS_PER_DAY)
    : 365;
  const yearsRemaining = Math.max(0, daysRemaining / DAYS_PER_YEAR);
  const monthsRemaining = Math.max(1, Math.ceil(daysRemaining / 30.4375));

  const safeRate = Math.max(0, Math.min(50, annualInflationPercent));
  const futureTargetPaise =
    inflationEnabled && yearsRemaining > 0 && safeRate > 0
      ? Math.round(
          targetTodayPaise * Math.pow(1 + safeRate / 100, yearsRemaining)
        )
      : targetTodayPaise;

  const inflationPremiumPaise = Math.max(0, futureTargetPaise - targetTodayPaise);
  const shortfallPaise = Math.max(0, futureTargetPaise - safeSaved);
  const baselineShortfallPaise = Math.max(0, targetTodayPaise - safeSaved);

  return {
    targetTodayPaise,
    yearsRemaining: Math.round(yearsRemaining * 100) / 100,
    monthsRemaining,
    effectiveRatePercent: inflationEnabled ? safeRate : 0,
    futureTargetPaise,
    inflationPremiumPaise,
    shortfallPaise,
    baselineMonthlySavingPaise: Math.ceil(
      baselineShortfallPaise / monthsRemaining
    ),
    adjustedMonthlySavingPaise: Math.ceil(shortfallPaise / monthsRemaining),
  };
}

export function getGoalTrackStatus(
  goal: Goal,
  now: Date = new Date()
): 'completed' | 'ahead' | 'on_track' | 'behind' {
  if (goal.isCompleted || (goal.targetPaise > 0 && goal.savedPaise >= goal.targetPaise)) {
    return 'completed';
  }
  if (goal.targetPaise <= 0) return 'on_track';

  const savedRatio = goal.savedPaise / goal.targetPaise;
  const startMs = Date.parse(goal.createdAt);
  const endMs = Date.parse(goal.deadline);
  const nowMs = now.getTime();

  if (
    !Number.isFinite(startMs) ||
    !Number.isFinite(endMs) ||
    endMs <= startMs
  ) {
    return savedRatio >= 0.5 ? 'on_track' : 'behind';
  }

  const elapsedRatio = Math.max(
    0,
    Math.min(1, (nowMs - startMs) / (endMs - startMs))
  );

  if (savedRatio >= elapsedRatio + 0.1) return 'ahead';
  if (savedRatio + 0.1 >= elapsedRatio) return 'on_track';
  return 'behind';
}

/**
 * Priority allocation from Savings surplus:
 * 1. Emergency Fund goal first (if 3-month rule is enabled)
 * 2. Active goals sorted by priority (high -> medium -> low), then earliest deadline.
 */
export function allocateSavingsAcrossGoals(params: {
  savingsPaise: number;
  goals: Goal[];
  emergencyFundRuleEnabled: boolean;
  emergencyTargetPaise?: number;
}): PriorityAllocationResult {
  let remaining = Math.max(0, Math.round(params.savingsPaise));
  const { goals, emergencyFundRuleEnabled, emergencyTargetPaise } = params;
  const allocations: GoalAllocationItem[] = [];

  if (remaining <= 0 || goals.length === 0) {
    return {
      allocations: [],
      totalAllocatedPaise: 0,
      unallocatedPaise: remaining,
    };
  }

  const ordered = [...goals]
    .filter((g) => !g.isCompleted && g.savedPaise < g.targetPaise)
    .sort((a, b) => {
      if (emergencyFundRuleEnabled) {
        if (a.isEmergencyFund && !b.isEmergencyFund) return -1;
        if (!a.isEmergencyFund && b.isEmergencyFund) return 1;
      }
      const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (pDiff !== 0) return pDiff;
      return a.deadline.localeCompare(b.deadline);
    });

  for (const goal of ordered) {
    if (remaining <= 0) break;
    const capTarget =
      goal.isEmergencyFund && emergencyTargetPaise !== undefined
        ? Math.max(goal.targetPaise, emergencyTargetPaise)
        : goal.targetPaise;
    const needed = Math.max(0, capTarget - goal.savedPaise);
    if (needed <= 0) continue;

    const grant = Math.min(remaining, needed);
    allocations.push({
      goalId: goal.id,
      goalName: goal.name,
      amountPaise: grant,
    });
    remaining -= grant;
  }

  const totalAllocatedPaise = allocations.reduce(
    (sum, item) => sum + item.amountPaise,
    0
  );

  return {
    allocations,
    totalAllocatedPaise,
    unallocatedPaise: Math.max(0, Math.round(params.savingsPaise) - totalAllocatedPaise),
  };
}

