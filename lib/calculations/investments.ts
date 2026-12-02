import { NavPoint } from '@/lib/api/mfapi';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface CashflowEntry {
  dateIso: string;
  /** Negative for investments/outflows, positive for redemption/final value */
  amount: number;
}

export interface SipSeriesPoint {
  dateIso: string;
  investedPaise: number;
  valuePaise: number;
}

export interface RealSipSimulationResult {
  installmentsCount: number;
  totalUnits: number;
  investedPaise: number;
  currentValuePaise: number;
  gainPaise: number;
  absoluteReturnPercent: number;
  xirrPercent: number | null;
  latestNav: number;
  latestNavDateIso: string;
  series: SipSeriesPoint[];
}

export interface LumpSumSimulationResult {
  units: number;
  entryNav: number;
  entryDateIso: string;
  latestNav: number;
  latestDateIso: string;
  investedPaise: number;
  currentValuePaise: number;
  gainPaise: number;
  cagrPercent: number | null;
  series: SipSeriesPoint[];
}

export interface TrailingReturnsSummary {
  return1YPercent: number | null;
  return3YPercent: number | null;
  return5YPercent: number | null;
  latestNav: number | null;
  latestDateIso: string | null;
}

export interface DepositMaturityResult {
  totalDepositedPaise: number;
  maturityAmountPaise: number;
  interestEarnedPaise: number;
}

/**
 * Binary-search lookup for the first NAV point on or after targetIsoDate
 * (handles market holidays & weekends by falling forward to next trading day).
 */
export function findNavOnOrAfter(
  navAsc: NavPoint[],
  targetIsoDate: string
): NavPoint | null {
  if (navAsc.length === 0) return null;
  const last = navAsc[navAsc.length - 1];
  if (!last || targetIsoDate > last.dateIso) return null;

  let lo = 0;
  let hi = navAsc.length - 1;
  let ans: NavPoint | null = null;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const point = navAsc[mid];
    if (!point) break;
    if (point.dateIso >= targetIsoDate) {
      ans = point;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return ans;
}

function addMonthsClamped(isoDate: string, monthsToAdd: number): string {
  const [yStr = '2024', mStr = '1', dStr = '1'] = isoDate.split('-');
  const startYear = Number.parseInt(yStr, 10);
  const startMonth = Number.parseInt(mStr, 10) - 1;
  const desiredDay = Number.parseInt(dStr, 10);

  const probe = new Date(Date.UTC(startYear, startMonth + monthsToAdd, 1));
  const y = probe.getUTCFullYear();
  const m = probe.getUTCMonth();
  const maxDayInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const clampedDay = Math.min(desiredDay, maxDayInMonth);

  const mm = String(m + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${y}-${mm}-${dd}`;
}

function daysBetweenIso(startIso: string, endIso: string): number {
  const s = Date.parse(`${startIso}T00:00:00Z`);
  const e = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
  return (e - s) / MS_PER_DAY;
}

/**
 * Computes Annualized XIRR (%) using bisection-guarded Newton-Raphson.
 * Returns null if cashflows lack both positive & negative values or span < 1 day.
 */
export function computeXirrPercent(cashflows: CashflowEntry[]): number | null {
  if (cashflows.length < 2) return null;

  const hasNeg = cashflows.some((c) => c.amount < 0);
  const hasPos = cashflows.some((c) => c.amount > 0);
  if (!hasNeg || !hasPos) return null;

  const sorted = [...cashflows].sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  const t0 = sorted[0]?.dateIso;
  const tLast = sorted[sorted.length - 1]?.dateIso;
  if (!t0 || !tLast || daysBetweenIso(t0, tLast) <= 0) return null;

  const npv = (rate: number): number => {
    const base = 1 + rate;
    if (base <= 0) return Number.POSITIVE_INFINITY;
    let total = 0;
    for (const cf of sorted) {
      const years = daysBetweenIso(t0, cf.dateIso) / 365;
      total += cf.amount / Math.pow(base, years);
    }
    return total;
  };

  // Bracket search between -95% and +500% annualized
  let low = -0.95;
  let high = 5.0;
  let fLow = npv(low);
  let fHigh = npv(high);

  if (!Number.isFinite(fLow) || !Number.isFinite(fHigh)) return null;
  if (fLow * fHigh > 0) {
    // Expand upper bracket if extreme gain
    high = 50.0;
    fHigh = npv(high);
    if (fLow * fHigh > 0) return null;
  }

  for (let i = 0; i < 80; i++) {
    const mid = (low + high) / 2;
    const fMid = npv(mid);
    if (!Number.isFinite(fMid)) return null;
    if (Math.abs(fMid) < 1e-6 || high - low < 1e-6) {
      return Math.round(mid * 10000) / 100;
    }
    if (fLow * fMid <= 0) {
      high = mid;
      fHigh = fMid;
    } else {
      low = mid;
      fLow = fMid;
    }
  }

  const finalRate = (low + high) / 2;
  return Number.isFinite(finalRate) ? Math.round(finalRate * 10000) / 100 : null;
}

export function simulateRealSip(params: {
  navAsc: NavPoint[];
  monthlyAmountPaise: number;
  startDateIso: string;
}): RealSipSimulationResult | null {
  const { navAsc, monthlyAmountPaise, startDateIso } = params;
  if (navAsc.length === 0 || monthlyAmountPaise <= 0) return null;

  const latestPoint = navAsc[navAsc.length - 1];
  if (!latestPoint) return null;

  const cashflows: CashflowEntry[] = [];
  const purchaseDates = new Map<string, number>(); // actual trading dateIso -> units bought that day

  let monthIdx = 0;
  let installmentsCount = 0;
  let totalUnits = 0;

  while (monthIdx < 600) {
    const scheduledIso = addMonthsClamped(startDateIso, monthIdx);
    if (scheduledIso > latestPoint.dateIso) break;
    const navPt = findNavOnOrAfter(navAsc, scheduledIso);
    if (!navPt) break;

    const unitsBought = monthlyAmountPaise / 100 / navPt.nav;
    totalUnits += unitsBought;
    installmentsCount += 1;
    cashflows.push({ dateIso: navPt.dateIso, amount: -monthlyAmountPaise / 100 });
    purchaseDates.set(
      navPt.dateIso,
      (purchaseDates.get(navPt.dateIso) ?? 0) + unitsBought
    );
    monthIdx += 1;
  }

  if (installmentsCount === 0) return null;

  const investedPaise = installmentsCount * monthlyAmountPaise;
  const currentValuePaise = Math.round(totalUnits * latestPoint.nav * 100);
  const gainPaise = currentValuePaise - investedPaise;
  const absoluteReturnPercent =
    investedPaise > 0
      ? Math.round((gainPaise / investedPaise) * 1000) / 10
      : 0;

  cashflows.push({
    dateIso: latestPoint.dateIso,
    amount: currentValuePaise / 100,
  });
  const xirrPercent = computeXirrPercent(cashflows);

  // Build daily valuation curve starting from first purchase date
  const firstTradeIso = Array.from(purchaseDates.keys())[0] ?? latestPoint.dateIso;
  let runningUnits = 0;
  let runningInvested = 0;
  const series: SipSeriesPoint[] = [];

  for (const pt of navAsc) {
    if (pt.dateIso < firstTradeIso) continue;
    const boughtToday = purchaseDates.get(pt.dateIso);
    if (boughtToday) {
      runningUnits += boughtToday;
      // Count how many monthly chunks occurred on this trading date
      const ratioCount = Math.max(
        1,
        Math.round((boughtToday * pt.nav * 100) / monthlyAmountPaise)
      );
      runningInvested += ratioCount * monthlyAmountPaise;
    }
    series.push({
      dateIso: pt.dateIso,
      investedPaise: runningInvested,
      valuePaise: Math.round(runningUnits * pt.nav * 100),
    });
  }

  return {
    installmentsCount,
    totalUnits: Math.round(totalUnits * 10000) / 10000,
    investedPaise,
    currentValuePaise,
    gainPaise,
    absoluteReturnPercent,
    xirrPercent,
    latestNav: latestPoint.nav,
    latestNavDateIso: latestPoint.dateIso,
    series,
  };
}

export function simulateLumpSum(params: {
  navAsc: NavPoint[];
  amountPaise: number;
  startDateIso: string;
}): LumpSumSimulationResult | null {
  const { navAsc, amountPaise, startDateIso } = params;
  if (navAsc.length === 0 || amountPaise <= 0) return null;

  const entryPoint = findNavOnOrAfter(navAsc, startDateIso);
  const latestPoint = navAsc[navAsc.length - 1];
  if (!entryPoint || !latestPoint) return null;

  const units = amountPaise / 100 / entryPoint.nav;
  const currentValuePaise = Math.round(units * latestPoint.nav * 100);
  const gainPaise = currentValuePaise - amountPaise;

  const years = Math.max(
    0,
    daysBetweenIso(entryPoint.dateIso, latestPoint.dateIso) / 365
  );
  const cagrPercent =
    years >= 1 / 12 && entryPoint.nav > 0
      ? Math.round(
          (Math.pow(latestPoint.nav / entryPoint.nav, 1 / years) - 1) * 10000
        ) / 100
      : null;

  const series: SipSeriesPoint[] = navAsc
    .filter((pt) => pt.dateIso >= entryPoint.dateIso)
    .map((pt) => ({
      dateIso: pt.dateIso,
      investedPaise: amountPaise,
      valuePaise: Math.round(units * pt.nav * 100),
    }));

  return {
    units: Math.round(units * 10000) / 10000,
    entryNav: entryPoint.nav,
    entryDateIso: entryPoint.dateIso,
    latestNav: latestPoint.nav,
    latestDateIso: latestPoint.dateIso,
    investedPaise: amountPaise,
    currentValuePaise,
    gainPaise,
    cagrPercent,
    series,
  };
}

export function computeFundTrailingReturns(
  navAsc: NavPoint[]
): TrailingReturnsSummary {
  const latest = navAsc[navAsc.length - 1];
  if (!latest) {
    return {
      return1YPercent: null,
      return3YPercent: null,
      return5YPercent: null,
      latestNav: null,
      latestDateIso: null,
    };
  }

  const calcCagrForYears = (years: number): number | null => {
    const startIso = addMonthsClamped(latest.dateIso, -years * 12);
    const earliest = navAsc[0];
    if (!earliest || earliest.dateIso > startIso) {
      // Allow up to 10 days tolerance for launch/holiday near boundary
      if (!earliest || daysBetweenIso(startIso, earliest.dateIso) > 10) {
        return null;
      }
    }
    const basePt = findNavOnOrAfter(navAsc, startIso);
    if (!basePt || basePt.nav <= 0) return null;
    const ratio = latest.nav / basePt.nav;
    const annualized =
      years === 1 ? ratio - 1 : Math.pow(ratio, 1 / years) - 1;
    return Math.round(annualized * 10000) / 100;
  };

  return {
    return1YPercent: calcCagrForYears(1),
    return3YPercent: calcCagrForYears(3),
    return5YPercent: calcCagrForYears(5),
    latestNav: latest.nav,
    latestDateIso: latest.dateIso,
  };
}

/**
 * Indian Bank Fixed Deposit quarterly-compounded maturity calculation.
 */
export function calculateFdMaturity(params: {
  principalPaise: number;
  annualRatePercent: number;
  tenureMonths: number;
  compoundsPerYear?: number;
}): DepositMaturityResult {
  const {
    principalPaise,
    annualRatePercent,
    tenureMonths,
    compoundsPerYear = 4,
  } = params;
  const safeP = Math.max(0, Math.round(principalPaise));
  const years = Math.max(0, tenureMonths) / 12;
  const r = Math.max(0, annualRatePercent) / 100;

  if (safeP === 0 || years === 0) {
    return {
      totalDepositedPaise: safeP,
      maturityAmountPaise: safeP,
      interestEarnedPaise: 0,
    };
  }

  const maturityAmountPaise = Math.round(
    safeP * Math.pow(1 + r / compoundsPerYear, compoundsPerYear * years)
  );
  return {
    totalDepositedPaise: safeP,
    maturityAmountPaise,
    interestEarnedPaise: Math.max(0, maturityAmountPaise - safeP),
  };
}

/**
 * Indian Bank Recurring Deposit maturity calculation (quarterly compounding on monthly deposits).
 */
export function calculateRdMaturity(params: {
  monthlyDepositPaise: number;
  annualRatePercent: number;
  tenureMonths: number;
}): DepositMaturityResult {
  const { monthlyDepositPaise, annualRatePercent, tenureMonths } = params;
  const safeD = Math.max(0, Math.round(monthlyDepositPaise));
  const months = Math.max(0, Math.round(tenureMonths));
  const totalDepositedPaise = safeD * months;

  if (safeD === 0 || months === 0) {
    return {
      totalDepositedPaise: 0,
      maturityAmountPaise: 0,
      interestEarnedPaise: 0,
    };
  }

  const r = Math.max(0, annualRatePercent) / 100;
  const n = 4; // quarterly compounding standard in Indian banks
  let maturityFloat = 0;

  for (let m = 0; m < months; m++) {
    const remainingYears = (months - m) / 12;
    maturityFloat += safeD * Math.pow(1 + r / n, n * remainingYears);
  }

  const maturityAmountPaise = Math.round(maturityFloat);
  return {
    totalDepositedPaise,
    maturityAmountPaise,
    interestEarnedPaise: Math.max(0, maturityAmountPaise - totalDepositedPaise),
  };
}

