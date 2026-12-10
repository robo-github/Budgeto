import { formatCurrency, toISODateString, toMonthKey } from '@/lib/formatters';
import { Loan } from '@/types';

import { getClampedDayInMonth } from './recurring';

export interface AmortizationRow {
  monthIndex: number;
  dueDate: string;
  openingBalancePaise: number;
  emiPaise: number;
  principalPaise: number;
  interestPaise: number;
  closingBalancePaise: number;
}

export type LoanStatusKind = 'upcoming' | 'due_today' | 'overdue' | 'paid';

export interface LoanDueStatus {
  status: LoanStatusKind;
  dueDateIso: string;
  daysLeft: number;
  daysOverdue: number;
}

export type DebtToIncomeTone = 'green' | 'amber' | 'red';

export interface DebtToIncomeResult {
  ratio: number;
  percent: number;
  tone: DebtToIncomeTone;
}

export interface StrategyPayoffResult {
  strategy: 'baseline' | 'avalanche' | 'snowball';
  monthsToDebtFree: number;
  debtFreeDate: string;
  totalInterestPaise: number;
  interestSavedPaise: number;
  monthsSaved: number;
}

export interface PayoffComparison {
  baseline: StrategyPayoffResult;
  avalanche: StrategyPayoffResult;
  snowball: StrategyPayoffResult;
  recommendedStrategy: 'avalanche' | 'snowball';
  recommendationReason: string;
}

export interface PrepaymentSimulation {
  baselineMonths: number;
  newMonths: number;
  monthsSaved: number;
  baselineInterestPaise: number;
  newInterestPaise: number;
  interestSavedPaise: number;
  newDebtFreeDate: string;
}

export interface CreditCardSummary {
  limitPaise: number;
  usedPaise: number;
  availablePaise: number;
  utilizationPercent: number;
  totalRepaidPaise: number;
  repaidPercent: number;
  lastPaidAmountPaise: number;
  lastPaidDate?: string;
}

export function isCreditCardLoan(loan: Pick<Loan, 'type'>): boolean {
  return loan.type === 'credit_card';
}

export function isLoanMonthSkipped(
  loan: Pick<Loan, 'skippedMonths' | 'lastPaidMonth'>,
  monthKey: string
): boolean {
  if (loan.lastPaidMonth === monthKey) return false;
  return (loan.skippedMonths ?? []).includes(monthKey);
}

export function getCreditCardSummary(loan: Loan): CreditCardSummary {
  const limitPaise = Math.max(0, Math.round(loan.creditLimitPaise ?? 0));
  const usedPaise = Math.max(0, Math.round(loan.outstandingPaise));
  const availablePaise =
    limitPaise > 0 ? Math.max(0, limitPaise - usedPaise) : 0;
  const utilizationPercent =
    limitPaise > 0
      ? Math.min(100, Math.round((usedPaise / limitPaise) * 100))
      : 0;
  const totalRepaidPaise = Math.max(0, Math.round(loan.totalRepaidPaise ?? 0));
  const totalCycle = totalRepaidPaise + usedPaise;
  const repaidPercent =
    totalCycle > 0 ? Math.min(100, Math.round((totalRepaidPaise / totalCycle) * 100)) : 100;
  const lastPaidAmountPaise = Math.max(
    0,
    Math.round(loan.lastPaidAmountPaise ?? loan.repaymentHistory?.[0]?.amountPaise ?? 0)
  );
  const lastPaidDate = loan.lastPaidDate ?? loan.repaymentHistory?.[0]?.date;

  return {
    limitPaise,
    usedPaise,
    availablePaise,
    utilizationPercent,
    totalRepaidPaise,
    repaidPercent,
    lastPaidAmountPaise,
    lastPaidDate,
  };
}

/**
 * Standard reducing-balance EMI formula (supports 0% interest-free EMIs).
 */
export function calculateEmiPaise(
  principalPaise: number,
  annualInterestRate: number,
  tenureMonths: number
): number {
  if (principalPaise <= 0 || tenureMonths <= 0) {
    return 0;
  }
  const safePrincipal = Math.round(principalPaise);
  const safeTenure = Math.round(tenureMonths);

  if (annualInterestRate <= 0) {
    return Math.round(safePrincipal / safeTenure);
  }

  const r = annualInterestRate / 12 / 100;
  const factor = Math.pow(1 + r, safeTenure);
  return Math.round((safePrincipal * r * factor) / (factor - 1));
}

function addMonthsWithClampedDay(
  year: number,
  monthIndex0: number,
  dueDay: number,
  offsetMonths: number
): string {
  const target = new Date(year, monthIndex0 + offsetMonths, 1);
  const clamped = getClampedDayInMonth(
    target.getFullYear(),
    target.getMonth(),
    dueDay
  );
  const m = String(target.getMonth() + 1).padStart(2, '0');
  const d = String(clamped).padStart(2, '0');
  return `${target.getFullYear()}-${m}-${d}`;
}

/**
 * Generates an amortization schedule from an opening balance and interest rate.
 */
export function generateAmortizationSchedule(params: {
  principalPaise: number;
  annualInterestRate: number;
  tenureMonths: number;
  emiPaise?: number;
  dueDay?: number;
  startDate?: string;
}): AmortizationRow[] {
  const {
    principalPaise,
    annualInterestRate,
    tenureMonths,
    dueDay = 5,
    startDate = toISODateString(new Date()),
  } = params;

  if (principalPaise <= 0 || tenureMonths <= 0) {
    return [];
  }

  const emi =
    params.emiPaise && params.emiPaise > 0
      ? Math.round(params.emiPaise)
      : calculateEmiPaise(principalPaise, annualInterestRate, tenureMonths);

  const r = annualInterestRate > 0 ? annualInterestRate / 12 / 100 : 0;
  const [startYearStr, startMonthStr] = startDate.split('-');
  const startYear = Number(startYearStr) || new Date().getFullYear();
  const startMonth0 = (Number(startMonthStr) || 1) - 1;

  const rows: AmortizationRow[] = [];
  let balance = Math.round(principalPaise);
  const maxIterations = Math.min(600, Math.round(tenureMonths) + 12);

  for (let i = 0; i < maxIterations && balance > 0; i += 1) {
    const interestPaise = r > 0 ? Math.round(balance * r) : 0;
    const isFinalPlannedMonth = i === tenureMonths - 1;
    let principalComponent: number;
    let actualEmi: number;

    if (isFinalPlannedMonth || balance + interestPaise <= emi) {
      principalComponent = balance;
      actualEmi = balance + interestPaise;
    } else {
      principalComponent = Math.max(0, Math.min(balance, emi - interestPaise));
      actualEmi = principalComponent + interestPaise;
    }

    const closingBalancePaise = Math.max(0, balance - principalComponent);

    rows.push({
      monthIndex: i + 1,
      dueDate: addMonthsWithClampedDay(startYear, startMonth0, dueDay, i),
      openingBalancePaise: balance,
      emiPaise: actualEmi,
      principalPaise: principalComponent,
      interestPaise,
      closingBalancePaise,
    });

    balance = closingBalancePaise;
    if (principalComponent === 0 && interestPaise >= emi) {
      // Guard against non-amortizing rates
      break;
    }
  }

  return rows;
}

/**
 * Calculates remaining principal after k EMI payments.
 */
export function calculateOutstandingAfterPayments(params: {
  principalPaise: number;
  annualInterestRate: number;
  tenureMonths: number;
  paymentsMade: number;
  emiPaise?: number;
}): number {
  const schedule = generateAmortizationSchedule(params);
  if (params.paymentsMade <= 0) {
    return Math.round(params.principalPaise);
  }
  const index = Math.min(params.paymentsMade, schedule.length) - 1;
  if (index < 0) return Math.round(params.principalPaise);
  return schedule[index]?.closingBalancePaise ?? 0;
}

/**
 * Computes total remaining interest and expected end date for a loan.
 */
export function getLoanPayoffSummary(
  loan: Loan,
  referenceDate: Date = new Date()
): {
  remainingMonths: number;
  totalInterestRemainingPaise: number;
  endDateIso: string;
} {
  if (loan.outstandingPaise <= 0) {
    return {
      remainingMonths: 0,
      totalInterestRemainingPaise: 0,
      endDateIso: toISODateString(referenceDate),
    };
  }

  const remainingTenure = isCreditCardLoan(loan)
    ? Math.max(1, Math.ceil(loan.outstandingPaise / Math.max(1, loan.emiPaise || loan.outstandingPaise)))
    : Math.max(1, loan.tenureMonths - loan.emisPaid);
  const schedule = generateAmortizationSchedule({
    principalPaise: loan.outstandingPaise,
    annualInterestRate: loan.annualInterestRate,
    tenureMonths: remainingTenure,
    emiPaise: loan.emiPaise,
    dueDay: loan.dueDay,
    startDate: toISODateString(referenceDate),
  });

  const totalInterestRemainingPaise = schedule.reduce(
    (sum, row) => sum + row.interestPaise,
    0
  );
  const endDateIso =
    schedule[schedule.length - 1]?.dueDate ?? toISODateString(referenceDate);

  return {
    remainingMonths: schedule.length,
    totalInterestRemainingPaise,
    endDateIso,
  };
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatLoanScheduleLabel(loan: Loan): string {
  if (loan.cadence === 'yearly' && loan.dueMonth) {
    const monthLabel = SHORT_MONTHS[loan.dueMonth - 1] ?? `M${loan.dueMonth}`;
    return `Yearly • ${loan.dueDay} ${monthLabel}`;
  }
  return `Monthly • Day ${loan.dueDay}`;
}

/**
 * Determines current due status, clamped due date (handling 31st in Feb/30-day months
 * and yearly cadence loans), days remaining, or days overdue.
 */
export function getLoanDueStatus(
  loan: Loan,
  referenceDate: Date = new Date()
): LoanDueStatus {
  const year = referenceDate.getFullYear();
  const month0 = referenceDate.getMonth();
  const todayDay = referenceDate.getDate();
  const currentMonthKey = toMonthKey(toISODateString(referenceDate));

  if (loan.cadence === 'yearly' && loan.dueMonth && loan.dueMonth >= 1 && loan.dueMonth <= 12) {
    const dueMonth0 = loan.dueMonth - 1;
    const clampedDay = getClampedDayInMonth(year, dueMonth0, loan.dueDay);
    const dueMonthStr = String(loan.dueMonth).padStart(2, '0');
    const dueDayStr = String(clampedDay).padStart(2, '0');
    const thisYearDueIso = `${year}-${dueMonthStr}-${dueDayStr}`;

    if (loan.outstandingPaise <= 0) {
      return { status: 'paid', dueDateIso: thisYearDueIso, daysLeft: 0, daysOverdue: 0 };
    }

    const paidThisYear = Boolean(
      loan.lastPaidMonth && loan.lastPaidMonth.startsWith(`${year}-`)
    );
    const todayStart = new Date(year, month0, todayDay);

    if (paidThisYear) {
      const nextClamped = getClampedDayInMonth(year + 1, dueMonth0, loan.dueDay);
      const nextDueIso = `${year + 1}-${dueMonthStr}-${String(nextClamped).padStart(2, '0')}`;
      const nextDateObj = new Date(year + 1, dueMonth0, nextClamped);
      const daysLeft = Math.max(
        0,
        Math.round((nextDateObj.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24))
      );
      return { status: 'paid', dueDateIso: nextDueIso, daysLeft, daysOverdue: 0 };
    }

    const thisYearDueDate = new Date(year, dueMonth0, clampedDay);
    const diffDays = Math.round(
      (thisYearDueDate.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays === 0) {
      return { status: 'due_today', dueDateIso: thisYearDueIso, daysLeft: 0, daysOverdue: 0 };
    }
    if (diffDays < 0) {
      return {
        status: 'overdue',
        dueDateIso: thisYearDueIso,
        daysLeft: 0,
        daysOverdue: Math.abs(diffDays),
      };
    }
    return {
      status: 'upcoming',
      dueDateIso: thisYearDueIso,
      daysLeft: diffDays,
      daysOverdue: 0,
    };
  }

  const clampedTodayMonthDue = getClampedDayInMonth(year, month0, loan.dueDay);

  const currentDueIso = `${currentMonthKey}-${String(
    clampedTodayMonthDue
  ).padStart(2, '0')}`;

  if (loan.outstandingPaise <= 0) {
    return {
      status: 'paid',
      dueDateIso: currentDueIso,
      daysLeft: 0,
      daysOverdue: 0,
    };
  }

  if (loan.lastPaidMonth === currentMonthKey) {
    const nextMonthDue = addMonthsWithClampedDay(year, month0, loan.dueDay, 1);
    const nextDateObj = new Date(`${nextMonthDue}T00:00:00`);
    const todayStart = new Date(year, month0, todayDay);
    const daysLeft = Math.max(
      0,
      Math.round(
        (nextDateObj.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24)
      )
    );
    return {
      status: 'paid',
      dueDateIso: nextMonthDue,
      daysLeft,
      daysOverdue: 0,
    };
  }

  if (todayDay === clampedTodayMonthDue) {
    return {
      status: 'due_today',
      dueDateIso: currentDueIso,
      daysLeft: 0,
      daysOverdue: 0,
    };
  }

  if (todayDay > clampedTodayMonthDue) {
    return {
      status: 'overdue',
      dueDateIso: currentDueIso,
      daysLeft: 0,
      daysOverdue: todayDay - clampedTodayMonthDue,
    };
  }

  return {
    status: 'upcoming',
    dueDateIso: currentDueIso,
    daysLeft: clampedTodayMonthDue - todayDay,
    daysOverdue: 0,
  };
}

/**
 * Computes Debt-to-Income ratio and status band:
 * green < 30%, amber 30%–40%, red > 40%.
 */
export function calculateDebtToIncome(
  totalMonthlyEmiPaise: number,
  stableMonthlyIncomePaise: number
): DebtToIncomeResult {
  if (totalMonthlyEmiPaise <= 0) {
    return { ratio: 0, percent: 0, tone: 'green' };
  }
  if (stableMonthlyIncomePaise <= 0) {
    return { ratio: 1, percent: 100, tone: 'red' };
  }
  const ratio = totalMonthlyEmiPaise / stableMonthlyIncomePaise;
  const percent = Math.round(ratio * 100);
  const tone: DebtToIncomeTone =
    ratio > 0.4 ? 'red' : ratio >= 0.3 ? 'amber' : 'green';
  return { ratio, percent, tone };
}

function simulateMultiLoanPayoff(
  loans: Loan[],
  strategy: 'baseline' | 'avalanche' | 'snowball',
  extraMonthlyPaise: number,
  referenceDate: Date
): { months: number; totalInterestPaise: number; debtFreeDate: string } {
  const active = loans
    .filter((l) => l.outstandingPaise > 0)
    .map((l) => ({
      id: l.id,
      balance: Math.round(l.outstandingPaise),
      rateMonthly: l.annualInterestRate > 0 ? l.annualInterestRate / 12 / 100 : 0,
      annualRate: l.annualInterestRate,
      emi: Math.max(100, Math.round(l.emiPaise)),
    }));

  if (active.length === 0) {
    return {
      months: 0,
      totalInterestPaise: 0,
      debtFreeDate: toISODateString(referenceDate),
    };
  }

  const totalMinimumBudget =
    active.reduce((sum, l) => sum + l.emi, 0) +
    (strategy === 'baseline' ? 0 : Math.max(0, Math.round(extraMonthlyPaise)));

  let months = 0;
  let totalInterestPaise = 0;
  const MAX_MONTHS = 600;

  while (active.some((l) => l.balance > 0) && months < MAX_MONTHS) {
    months += 1;
    let remainingBudget = totalMinimumBudget;

    // 1. Accrue monthly interest and pay minimum EMI on each active loan
    for (const loan of active) {
      if (loan.balance <= 0) continue;
      const interest =
        loan.rateMonthly > 0 ? Math.round(loan.balance * loan.rateMonthly) : 0;
      totalInterestPaise += interest;
      loan.balance += interest;

      if (strategy === 'baseline') {
        const pay = Math.min(loan.balance, loan.emi);
        loan.balance -= pay;
      } else {
        const pay = Math.min(loan.balance, Math.min(loan.emi, remainingBudget));
        loan.balance -= pay;
        remainingBudget -= pay;
      }
    }

    // 2. Snowball / Avalanche cascade any extra + freed EMI pool
    if (strategy !== 'baseline' && remainingBudget > 0) {
      const sortedTargets = active
        .filter((l) => l.balance > 0)
        .sort((a, b) =>
          strategy === 'avalanche'
            ? b.annualRate - a.annualRate || a.balance - b.balance
            : a.balance - b.balance || b.annualRate - a.annualRate
        );

      for (const target of sortedTargets) {
        if (remainingBudget <= 0) break;
        const extraPay = Math.min(target.balance, remainingBudget);
        target.balance -= extraPay;
        remainingBudget -= extraPay;
      }
    }
  }

  const endDate = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth() + months,
    referenceDate.getDate()
  );

  return {
    months,
    totalInterestPaise,
    debtFreeDate: toISODateString(endDate),
  };
}

/**
 * Compares Baseline vs Avalanche (highest interest first) vs Snowball (smallest balance first).
 */
export function comparePayoffStrategies(
  loans: Loan[],
  extraMonthlyPaise: number,
  referenceDate: Date = new Date()
): PayoffComparison {
  const baseSim = simulateMultiLoanPayoff(loans, 'baseline', 0, referenceDate);
  const avalancheSim = simulateMultiLoanPayoff(
    loans,
    'avalanche',
    extraMonthlyPaise,
    referenceDate
  );
  const snowballSim = simulateMultiLoanPayoff(
    loans,
    'snowball',
    extraMonthlyPaise,
    referenceDate
  );

  const baseline: StrategyPayoffResult = {
    strategy: 'baseline',
    monthsToDebtFree: baseSim.months,
    debtFreeDate: baseSim.debtFreeDate,
    totalInterestPaise: baseSim.totalInterestPaise,
    interestSavedPaise: 0,
    monthsSaved: 0,
  };

  const avalanche: StrategyPayoffResult = {
    strategy: 'avalanche',
    monthsToDebtFree: avalancheSim.months,
    debtFreeDate: avalancheSim.debtFreeDate,
    totalInterestPaise: avalancheSim.totalInterestPaise,
    interestSavedPaise: Math.max(
      0,
      baseSim.totalInterestPaise - avalancheSim.totalInterestPaise
    ),
    monthsSaved: Math.max(0, baseSim.months - avalancheSim.months),
  };

  const snowball: StrategyPayoffResult = {
    strategy: 'snowball',
    monthsToDebtFree: snowballSim.months,
    debtFreeDate: snowballSim.debtFreeDate,
    totalInterestPaise: snowballSim.totalInterestPaise,
    interestSavedPaise: Math.max(
      0,
      baseSim.totalInterestPaise - snowballSim.totalInterestPaise
    ),
    monthsSaved: Math.max(0, baseSim.months - snowballSim.months),
  };

  const activeLoans = loans.filter((l) => l.outstandingPaise > 0);
  const highestRateLoan = [...activeLoans].sort(
    (a, b) => b.annualInterestRate - a.annualInterestRate
  )[0];
  const smallestLoan = [...activeLoans].sort(
    (a, b) => a.outstandingPaise - b.outstandingPaise
  )[0];

  const avalancheSavesMore =
    avalanche.interestSavedPaise >= snowball.interestSavedPaise;
  const recommendedStrategy: 'avalanche' | 'snowball' = avalancheSavesMore
    ? 'avalanche'
    : 'snowball';

  let recommendationReason =
    'Add a loan to compare debt payoff strategies.';
  if (highestRateLoan && smallestLoan) {
    if (
      avalanche.interestSavedPaise - snowball.interestSavedPaise > 5_000 ||
      highestRateLoan.id === smallestLoan.id
    ) {
      recommendationReason = `Prepaying ${highestRateLoan.name} (${highestRateLoan.annualInterestRate}% p.a.) first saves the most interest (${formatCurrency(
        avalanche.interestSavedPaise
      )} saved overall).`;
    } else {
      recommendationReason = `Avalanche and Snowball save nearly the same interest, so clearing ${smallestLoan.name} (${formatCurrency(
        smallestLoan.outstandingPaise
      )}) first frees up a monthly EMI quickly.`;
    }
  }

  return {
    baseline,
    avalanche,
    snowball,
    recommendedStrategy,
    recommendationReason,
  };
}

/**
 * Simulates paying an extra monthly amount on a single loan.
 */
export function simulateLoanPrepayment(
  loan: Loan,
  extraMonthlyPaise: number,
  referenceDate: Date = new Date()
): PrepaymentSimulation {
  const base = simulateMultiLoanPayoff([loan], 'baseline', 0, referenceDate);
  const accelerated = simulateMultiLoanPayoff(
    [loan],
    'avalanche',
    extraMonthlyPaise,
    referenceDate
  );

  return {
    baselineMonths: base.months,
    newMonths: accelerated.months,
    monthsSaved: Math.max(0, base.months - accelerated.months),
    baselineInterestPaise: base.totalInterestPaise,
    newInterestPaise: accelerated.totalInterestPaise,
    interestSavedPaise: Math.max(
      0,
      base.totalInterestPaise - accelerated.totalInterestPaise
    ),
    newDebtFreeDate: accelerated.debtFreeDate,
  };
}

