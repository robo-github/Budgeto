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
    totalPnlPaise += pnl;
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

