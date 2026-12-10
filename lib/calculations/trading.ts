import { formatCurrency, toMonthKey } from '@/lib/formatters';
import {
  Holding,
  HoldingType,
  TradeEntry,
  TradeSide,
  TradeTag,
} from '@/types';

export interface TradeAnalyticsSummary {
  totalTrades: number;
  monthTradesCount: number;
  totalPnlPaise: number;
  grossPnlPaise: number;
  totalChargesPaise: number;
  totalProfitPaise: number;
  totalLossPaise: number;
  monthPnlPaise: number;
  todayPnlPaise: number;
  winCount: number;
  lossCount: number;
  breakevenCount: number;
  winRatePercent: number;
  avgWinPaise: number;
  avgLossPaise: number;
  biggestWinPaise: number;
  biggestLossPaise: number;
  lossLimitReached: boolean;
  capitalLostPercent: number;
  cumulativeSeries: { date: string; cumulativePnlPaise: number }[];
  monthlyBars: { monthKey: string; label: string; pnlPaise: number }[];
  insights: string[];
}

export interface TradingCalendarDay {
  day: number;
  dateIso: string;
  trades: TradeEntry[];
  tradeCount: number;
  netPnlPaise: number;
  chargesPaise: number;
  grossPnlPaise: number;
}

export interface TradingMonthCalendar {
  monthKey: string;
  monthLabel: string;
  weeks: (TradingCalendarDay | null)[][];
  tradeCount: number;
  netPnlPaise: number;
  grossPnlPaise: number;
  chargesPaise: number;
  winDays: number;
  lossDays: number;
}

export interface HoldingAllocationSlice {
  type: HoldingType;
  label: string;
  valuePaise: number;
  color: string;
  percent: number;
}

export interface PortfolioSummary {
  totalInvestedPaise: number;
  totalCurrentValuePaise: number;
  gainPaise: number;
  gainPercent: number;
  allocationSlices: HoldingAllocationSlice[];
}

export const HOLDING_TYPE_META: Record<
  HoldingType,
  { label: string; color: string }
> = {
  daily_plan: { label: 'Daily Bank Plan', color: '#0EA5E9' },
  mutual_fund_sip: { label: 'Mutual Fund SIP', color: '#383BFF' },
  stock: { label: 'Stocks', color: '#6729FF' },
  fd: { label: 'Fixed Deposit', color: '#10B981' },
  rd: { label: 'Recurring Deposit', color: '#97B2FF' },
  gold: { label: 'Gold', color: '#F59E0B' },
  ppf: { label: 'PPF', color: '#BAAEFF' },
  other: { label: 'Other Plan', color: '#64748B' },
};

const TAG_LABEL: Record<TradeTag, string> = {
  intraday: 'intraday',
  swing: 'swing',
  long_term: 'long-term',
};

const MONTH_SHORT_NAMES = [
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
];

export function computeTradeRealizedPnlPaise(params: {
  side: TradeSide;
  quantity: number;
  entryPricePaise: number;
  exitPricePaise: number;
  chargesPaise: number;
}): number {
  const { side, quantity, entryPricePaise, exitPricePaise, chargesPaise } =
    params;
  const qty = Math.max(0, quantity);
  const priceDiff =
    side === 'buy'
      ? exitPricePaise - entryPricePaise
      : entryPricePaise - exitPricePaise;
  return Math.round(priceDiff * qty) - Math.max(0, Math.round(chargesPaise));
}

function getLastNMonthKeys(anchorMonthKey: string, count: number): string[] {
  const [yStr = '2026', mStr = '1'] = anchorMonthKey.split('-');
  const year = Number.parseInt(yStr, 10);
  const month = Number.parseInt(mStr, 10) - 1;
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(year, month - i, 1));
    const yy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    keys.push(`${yy}-${mm}`);
  }
  return keys;
}

export function analyzeTrades(params: {
  trades: TradeEntry[];
  monthlyTradingCapPaise: number;
  monthlyMaxLossPaise?: number;
  currentMonthKey: string;
  todayIso?: string;
}): TradeAnalyticsSummary {
  const {
    trades,
    monthlyTradingCapPaise,
    monthlyMaxLossPaise = 0,
    currentMonthKey,
    todayIso = '',
  } = params;

  const sortedAsc = [...trades].sort((a, b) =>
    `${a.date}-${a.createdAt}`.localeCompare(`${b.date}-${b.createdAt}`)
  );

  let totalPnlPaise = 0;
  let totalChargesPaise = 0;
  let monthPnlPaise = 0;
  let todayPnlPaise = 0;
  let monthTradesCount = 0;

  let winCount = 0;
  let lossCount = 0;
  let breakevenCount = 0;
  let sumWinsPaise = 0;
  let sumLossesPaise = 0;
  let biggestWinPaise = 0;
  let biggestLossPaise = 0;

  const lossByTag: Record<TradeTag, number> = {
    intraday: 0,
    swing: 0,
    long_term: 0,
  };

  let runningCumulative = 0;
  const cumulativeSeries: { date: string; cumulativePnlPaise: number }[] = [];
  const monthMap = new Map<string, number>();

  for (const t of sortedAsc) {
    const pnl = Math.round(t.realizedPnlPaise);
    const charges = Math.max(0, Math.round(t.chargesPaise ?? 0));
    totalPnlPaise += pnl;
    totalChargesPaise += charges;
    runningCumulative += pnl;
    cumulativeSeries.push({ date: t.date, cumulativePnlPaise: runningCumulative });

    const mKey = toMonthKey(t.date);
    monthMap.set(mKey, (monthMap.get(mKey) ?? 0) + pnl);
    if (mKey === currentMonthKey) {
      monthPnlPaise += pnl;
      monthTradesCount += 1;
    }
    if (todayIso && t.date === todayIso) {
      todayPnlPaise += pnl;
    }

    if (pnl > 0) {
      winCount += 1;
      sumWinsPaise += pnl;
      if (pnl > biggestWinPaise) biggestWinPaise = pnl;
    } else if (pnl < 0) {
      lossCount += 1;
      const absLoss = Math.abs(pnl);
      sumLossesPaise += absLoss;
      if (absLoss > biggestLossPaise) biggestLossPaise = absLoss;
      lossByTag[t.tag] += absLoss;
    } else {
      breakevenCount += 1;
    }
  }

  const closedNonZero = winCount + lossCount;
  const winRatePercent =
    closedNonZero > 0 ? Math.round((winCount / closedNonZero) * 100) : 0;
  const avgWinPaise = winCount > 0 ? Math.round(sumWinsPaise / winCount) : 0;
  const avgLossPaise = lossCount > 0 ? Math.round(sumLossesPaise / lossCount) : 0;

  const lossLimitReached =
    monthlyMaxLossPaise > 0 &&
    monthPnlPaise < 0 &&
    Math.abs(monthPnlPaise) >= monthlyMaxLossPaise;

  const capitalLostPercent =
    monthlyTradingCapPaise > 0 && monthPnlPaise < 0
      ? Math.round((Math.abs(monthPnlPaise) / monthlyTradingCapPaise) * 100)
      : 0;

  const last6Months = getLastNMonthKeys(currentMonthKey, 6);
  const monthlyBars = last6Months.map((key) => {
    const [, mStr = '01'] = key.split('-');
    const mIdx = Math.max(0, Math.min(11, Number.parseInt(mStr, 10) - 1));
    return {
      monthKey: key,
      label: MONTH_SHORT_NAMES[mIdx] ?? key,
      pnlPaise: monthMap.get(key) ?? 0,
    };
  });

  const insights: string[] = [];
  if (monthPnlPaise < 0 && monthlyTradingCapPaise > 0) {
    if (lossLimitReached || capitalLostPercent >= 100) {
      insights.push(
        `You lost ${capitalLostPercent}% of your monthly trading cap this month. Stop trading and protect your capital.`
      );
    } else if (capitalLostPercent >= 10) {
      insights.push(
        `You lost ${capitalLostPercent}% of your trading cap this month (${formatCurrency(
          Math.abs(monthPnlPaise)
        )}).`
      );
    }
  }

  if (sumLossesPaise > 0) {
    const dominantTag = (Object.keys(lossByTag) as TradeTag[]).reduce((a, b) =>
      lossByTag[a] >= lossByTag[b] ? a : b
    );
    if (lossByTag[dominantTag] / sumLossesPaise >= 0.5) {
      insights.push(
        `Your losses are mostly from ${TAG_LABEL[dominantTag]} trades.`
      );
    }
  }

  if (winCount > 0 && lossCount > 0 && avgLossPaise > avgWinPaise) {
    insights.push(
      `Your average loss (${formatCurrency(avgLossPaise)}) is larger than your average win (${formatCurrency(avgWinPaise)}). Tighten stop-losses.`
    );
  }

  if (insights.length === 0 && totalPnlPaise > 0 && trades.length > 0) {
    insights.push(
      `Net realized gain of ${formatCurrency(totalPnlPaise)} across ${trades.length} trade${
        trades.length === 1 ? '' : 's'
      }. Consider withdrawing profits into Savings & Goals.`
    );
  }

  return {
    totalTrades: trades.length,
    monthTradesCount,
    totalPnlPaise,
    grossPnlPaise: totalPnlPaise + totalChargesPaise,
    totalChargesPaise,
    totalProfitPaise: sumWinsPaise,
    totalLossPaise: sumLossesPaise,
    monthPnlPaise,
    todayPnlPaise,
    winCount,
    lossCount,
    breakevenCount,
    winRatePercent,
    avgWinPaise,
    avgLossPaise,
    biggestWinPaise,
    biggestLossPaise,
    lossLimitReached,
    capitalLostPercent,
    cumulativeSeries,
    monthlyBars,
    insights,
  };
}

const MONTH_FULL_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr = '2026', mStr = '1'] = monthKey.split('-');
  const year = Number.parseInt(yStr, 10) || 2026;
  const monthIdx = (Number.parseInt(mStr, 10) || 1) - 1;
  const d = new Date(Date.UTC(year, monthIdx + deltaMonths, 1));
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${yy}-${mm}`;
}

export type TradeDateFilterPreset =
  | 'all_time'
  | 'this_week'
  | 'this_month'
  | 'this_year'
  | 'custom';

export function isValidIsoDate(raw: string): boolean {
  const clean = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  const [yStr, mStr, dStr] = clean.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function formatUtcDateIso(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns inclusive YYYY-MM-DD date bounds for the selected journal filter preset.
 * Week boundaries follow a Monday-to-Sunday schedule matching the trading calendar.
 */
export function getPresetDateBounds(params: {
  preset: TradeDateFilterPreset;
  todayIso: string;
  customStartIso?: string;
  customEndIso?: string;
}): { startIso: string | null; endIso: string | null } {
  const { preset, todayIso, customStartIso, customEndIso } = params;

  if (preset === 'all_time') {
    return { startIso: null, endIso: null };
  }

  if (preset === 'this_week') {
    const [yStr = '2026', mStr = '01', dStr = '01'] = todayIso.split('-');
    const anchor = new Date(
      Date.UTC(Number(yStr) || 2026, (Number(mStr) || 1) - 1, Number(dStr) || 1)
    );
    const weekdayMon0 = (anchor.getUTCDay() + 6) % 7;
    const monday = new Date(anchor);
    monday.setUTCDate(anchor.getUTCDate() - weekdayMon0);
    const sunday = new Date(monday);
    sunday.setUTCDate(monday.getUTCDate() + 6);
    return {
      startIso: formatUtcDateIso(monday),
      endIso: formatUtcDateIso(sunday),
    };
  }

  if (preset === 'this_month') {
    const [yStr = '2026', mStr = '01'] = todayIso.split('-');
    const y = Number(yStr) || 2026;
    const m = Number(mStr) || 1;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, '0');
    return {
      startIso: `${y}-${mm}-01`,
      endIso: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
    };
  }

  if (preset === 'this_year') {
    const year = todayIso.slice(0, 4);
    return {
      startIso: `${year}-01-01`,
      endIso: `${year}-12-31`,
    };
  }

  const start =
    customStartIso && isValidIsoDate(customStartIso)
      ? customStartIso.trim()
      : null;
  const end =
    customEndIso && isValidIsoDate(customEndIso) ? customEndIso.trim() : null;

  if (start && end && start > end) {
    return { startIso: end, endIso: start };
  }
  return { startIso: start, endIso: end };
}

export function filterTradesByDateRange(params: {
  trades: TradeEntry[];
  preset: TradeDateFilterPreset;
  todayIso: string;
  customStartIso?: string;
  customEndIso?: string;
}): TradeEntry[] {
  const { startIso, endIso } = getPresetDateBounds(params);
  if (!startIso && !endIso) {
    return params.trades;
  }
  return params.trades.filter((t) => {
    if (startIso && t.date < startIso) return false;
    if (endIso && t.date > endIso) return false;
    return true;
  });
}

export function buildMonthlyTradeCalendar(params: {
  trades: TradeEntry[];
  monthKey: string;
}): TradingMonthCalendar {
  const [yStr = '2026', mStr = '1'] = params.monthKey.split('-');
  const year = Number.parseInt(yStr, 10) || 2026;
  const monthIdx = Math.max(0, Math.min(11, (Number.parseInt(mStr, 10) || 1) - 1));
  const normalizedKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
  const monthLabel = `${MONTH_FULL_NAMES[monthIdx] ?? normalizedKey} ${year}`;

  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6 offset
  const firstJsWeekday = new Date(Date.UTC(year, monthIdx, 1)).getUTCDay();
  const leadingEmpty = (firstJsWeekday + 6) % 7;

  const byDate = new Map<string, TradeEntry[]>();
  for (const t of params.trades) {
    if (toMonthKey(t.date) !== normalizedKey) continue;
    const list = byDate.get(t.date) ?? [];
    list.push(t);
    byDate.set(t.date, list);
  }

  let monthNet = 0;
  let monthCharges = 0;
  let monthTradeCount = 0;
  let winDays = 0;
  let lossDays = 0;

  const flatCells: (TradingCalendarDay | null)[] = [];
  for (let i = 0; i < leadingEmpty; i++) {
    flatCells.push(null);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const dateIso = `${normalizedKey}-${String(day).padStart(2, '0')}`;
    const dayTrades = (byDate.get(dateIso) ?? []).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    let netPnlPaise = 0;
    let chargesPaise = 0;
    for (const tr of dayTrades) {
      netPnlPaise += Math.round(tr.realizedPnlPaise);
      chargesPaise += Math.max(0, Math.round(tr.chargesPaise ?? 0));
    }
    const grossPnlPaise = netPnlPaise + chargesPaise;

    if (dayTrades.length > 0) {
      monthNet += netPnlPaise;
      monthCharges += chargesPaise;
      monthTradeCount += dayTrades.length;
      if (netPnlPaise > 0) winDays += 1;
      else if (netPnlPaise < 0) lossDays += 1;
    }

    flatCells.push({
      day,
      dateIso,
      trades: dayTrades,
      tradeCount: dayTrades.length,
      netPnlPaise,
      chargesPaise,
      grossPnlPaise,
    });
  }

  while (flatCells.length % 7 !== 0) {
    flatCells.push(null);
  }

  const weeks: (TradingCalendarDay | null)[][] = [];
  for (let i = 0; i < flatCells.length; i += 7) {
    weeks.push(flatCells.slice(i, i + 7));
  }

  return {
    monthKey: normalizedKey,
    monthLabel,
    weeks,
    tradeCount: monthTradeCount,
    netPnlPaise: monthNet,
    grossPnlPaise: monthNet + monthCharges,
    chargesPaise: monthCharges,
    winDays,
    lossDays,
  };
}

export function summarizeHoldings(holdings: Holding[]): PortfolioSummary {
  const totalInvestedPaise = holdings.reduce(
    (sum, h) => sum + Math.max(0, h.investedPaise),
    0
  );
  const totalCurrentValuePaise = holdings.reduce(
    (sum, h) => sum + Math.max(0, h.currentValuePaise),
    0
  );
  const gainPaise = totalCurrentValuePaise - totalInvestedPaise;
  const gainPercent =
    totalInvestedPaise > 0
      ? Math.round((gainPaise / totalInvestedPaise) * 1000) / 10
      : 0;

  const byType = new Map<HoldingType, number>();
  for (const h of holdings) {
    const val = Math.max(0, h.currentValuePaise);
    if (val > 0) {
      byType.set(h.type, (byType.get(h.type) ?? 0) + val);
    }
  }

  const allocationSlices: HoldingAllocationSlice[] = Array.from(byType.entries())
    .map(([type, valuePaise]) => {
      const meta = HOLDING_TYPE_META[type];
      return {
        type,
        label: meta.label,
        valuePaise,
        color: meta.color,
        percent:
          totalCurrentValuePaise > 0
            ? Math.round((valuePaise / totalCurrentValuePaise) * 100)
            : 0,
      };
    })
    .sort((a, b) => b.valuePaise - a.valuePaise);

  return {
    totalInvestedPaise,
    totalCurrentValuePaise,
    gainPaise,
    gainPercent,
    allocationSlices,
  };
}

export function getNextSipDueInfo(
  sipDayOfMonth: number,
  now: Date = new Date()
): { daysLeft: number; label: string } {
  const clampedDay = Math.max(1, Math.min(28, Math.round(sipDayOfMonth)));
  const todayDay = now.getDate();

  if (todayDay === clampedDay) {
    return { daysLeft: 0, label: `SIP Day ${clampedDay} • Due today` };
  }

  let targetDate = new Date(now.getFullYear(), now.getMonth(), clampedDay);
  if (todayDay > clampedDay) {
    targetDate = new Date(now.getFullYear(), now.getMonth() + 1, clampedDay);
  }
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.round(
    (targetDate.getTime() - todayMid.getTime()) / (24 * 60 * 60 * 1000)
  );
  return { daysLeft, label: `SIP Day ${clampedDay} • in ${daysLeft}d` };
}

export function estimateMonthlyInvestmentPaise(holding: Holding): number {
  const installment = Math.max(0, holding.installmentPaise ?? 0);
  if (installment <= 0) return 0;
  if (holding.cadence === 'daily') {
    return installment * 30;
  }
  if (holding.cadence === 'monthly' || holding.sipDayOfMonth) {
    return installment;
  }
  return 0;
}

export function getInvestmentPlanScheduleLabel(
  holding: Holding,
  now: Date = new Date()
): string | null {
  const accountSuffix = holding.accountName ? ` • ${holding.accountName}` : '';
  if (holding.cadence === 'daily') {
    const amt = holding.installmentPaise
      ? ` ${formatCurrency(holding.installmentPaise)}/day`
      : '';
    return `Daily${amt}${accountSuffix}`;
  }
  if (holding.sipDayOfMonth) {
    const sipInfo = getNextSipDueInfo(holding.sipDayOfMonth, now);
    const amt = holding.installmentPaise
      ? ` • ${formatCurrency(holding.installmentPaise)}/mo`
      : '';
    return `${sipInfo.label}${amt}${accountSuffix}`;
  }
  return holding.accountName ? holding.accountName : null;
}

export type PlanDayPaymentStatus = 'paid' | 'not_paid' | 'pending';

export interface PlanDayStripItem {
  dateIso: string;
  dayNumber: number;
  weekdayShort: string;
  isToday: boolean;
  status: PlanDayPaymentStatus;
}

export interface PlanMonthStripItem {
  monthKey: string;
  label: string;
  dateIso: string;
  isCurrentMonth: boolean;
  status: PlanDayPaymentStatus;
}

const WEEKDAY_SINGLE = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

export function getHoldingPaidDateSet(holding: Holding): Set<string> {
  const set = new Set<string>(holding.paidDates ?? []);
  if (holding.lastContributionDate) {
    set.add(holding.lastContributionDate);
  }
  return set;
}

export function getHoldingDateStatus(
  holding: Holding,
  dateIso: string
): PlanDayPaymentStatus {
  if (getHoldingPaidDateSet(holding).has(dateIso)) {
    return 'paid';
  }
  if ((holding.skippedDates ?? []).includes(dateIso)) {
    return 'not_paid';
  }
  return 'pending';
}

export function getHoldingPeriodStatus(
  holding: Holding,
  todayIso: string
): PlanDayPaymentStatus {
  if (holding.cadence === 'daily') {
    return getHoldingDateStatus(holding, todayIso);
  }
  const monthKey = todayIso.slice(0, 7);
  const paidSet = getHoldingPaidDateSet(holding);
  for (const d of paidSet) {
    if (d.startsWith(monthKey)) return 'paid';
  }
  for (const d of holding.skippedDates ?? []) {
    if (d.startsWith(monthKey)) return 'not_paid';
  }
  return 'pending';
}

export function getHoldingRecentDayStrip(
  holding: Holding,
  days = 7,
  todayIso?: string
): PlanDayStripItem[] {
  const anchorIso =
    todayIso && isValidIsoDate(todayIso)
      ? todayIso
      : formatUtcDateIso(new Date());
  const [yStr = '2026', mStr = '01', dStr = '01'] = anchorIso.split('-');
  const anchor = new Date(
    Date.UTC(Number(yStr) || 2026, (Number(mStr) || 1) - 1, Number(dStr) || 1)
  );

  const items: PlanDayStripItem[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const dt = new Date(anchor);
    dt.setUTCDate(anchor.getUTCDate() - offset);
    const dateIso = formatUtcDateIso(dt);
    items.push({
      dateIso,
      dayNumber: dt.getUTCDate(),
      weekdayShort: WEEKDAY_SINGLE[dt.getUTCDay()] ?? 'D',
      isToday: offset === 0,
      status: getHoldingDateStatus(holding, dateIso),
    });
  }
  return items;
}

export function getHoldingRecentMonthStrip(
  holding: Holding,
  months = 4,
  todayIso?: string
): PlanMonthStripItem[] {
  const anchorIso =
    todayIso && isValidIsoDate(todayIso)
      ? todayIso
      : formatUtcDateIso(new Date());
  const currentMonthKey = anchorIso.slice(0, 7);
  const paidSet = getHoldingPaidDateSet(holding);
  const skipped = holding.skippedDates ?? [];
  const dueDay = Math.max(1, Math.min(28, holding.sipDayOfMonth ?? 1));

  const items: PlanMonthStripItem[] = [];
  for (let offset = months - 1; offset >= 0; offset--) {
    const monthKey = shiftMonthKey(currentMonthKey, -offset);
    const mNum = Number.parseInt(monthKey.split('-')[1] ?? '1', 10) || 1;
    const label = MONTH_SHORT_NAMES[Math.max(0, Math.min(11, mNum - 1))] ?? monthKey;
    const defaultDateIso =
      offset === 0
        ? anchorIso
        : `${monthKey}-${String(dueDay).padStart(2, '0')}`;

    let status: PlanDayPaymentStatus = 'pending';
    for (const d of paidSet) {
      if (d.startsWith(monthKey)) {
        status = 'paid';
        break;
      }
    }
    if (status === 'pending' && skipped.some((d) => d.startsWith(monthKey))) {
      status = 'not_paid';
    }

    items.push({
      monthKey,
      label,
      dateIso: defaultDateIso,
      isCurrentMonth: offset === 0,
      status,
    });
  }
  return items;
}

