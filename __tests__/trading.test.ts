import {
  analyzeTrades,
  buildMonthlyTradeCalendar,
  computeTradeRealizedPnlPaise,
  estimateMonthlyInvestmentPaise,
  filterTradesByDateRange,
  getHoldingDateStatus,
  getHoldingPeriodStatus,
  getHoldingRecentDayStrip,
  getHoldingRecentMonthStrip,
  getInvestmentPlanScheduleLabel,
  getNextSipDueInfo,
  getPresetDateBounds,
  shiftMonthKey,
  summarizeHoldings,
} from '@/lib/calculations';
import { Holding, TradeEntry } from '@/types';

describe('Trading journal analytics & long-term holdings calculations', () => {
  it('computes realized P&L accurately for long (buy) and short (sell) trades after brokerage', () => {
    // Buy 10 @ ₹100 (10,000p), sell @ ₹125 (12,500p), charges ₹40 (4,000p) -> (2,500*10) - 4,000 = 21,000p
    expect(
      computeTradeRealizedPnlPaise({
        side: 'buy',
        quantity: 10,
        entryPricePaise: 10_000,
        exitPricePaise: 12_500,
        chargesPaise: 4_000,
      })
    ).toBe(21_000);

    // Short sell 20 @ ₹200 (20,000p), buy back @ ₹180 (18,000p), charges ₹50 (5,000p) -> 40,000 - 5,000 = 35,000p
    expect(
      computeTradeRealizedPnlPaise({
        side: 'sell',
        quantity: 20,
        entryPricePaise: 20_000,
        exitPricePaise: 18_000,
        chargesPaise: 5_000,
      })
    ).toBe(35_000);
  });

  it('calculates win rate, average win/loss, biggest loss, max loss trigger, and rule insights', () => {
    const trades: TradeEntry[] = [
      {
        id: 't1',
        date: '2026-06-02',
        instrument: 'fno',
        symbol: 'NIFTY',
        side: 'buy',
        quantity: 50,
        entryPricePaise: 10_000,
        exitPricePaise: 12_000,
        chargesPaise: 5_000,
        realizedPnlPaise: 95_000, // +950 INR
        tag: 'swing',
        createdAt: '2026-06-02T10:00:00.000Z',
      },
      {
        id: 't2',
        date: '2026-06-05',
        instrument: 'fno',
        symbol: 'BANKNIFTY',
        side: 'buy',
        quantity: 15,
        entryPricePaise: 20_000,
        exitPricePaise: 12_000,
        chargesPaise: 5_000,
        realizedPnlPaise: -125_000, // -1250 INR (intraday)
        tag: 'intraday',
        createdAt: '2026-06-05T11:00:00.000Z',
      },
      {
        id: 't3',
        date: '2026-06-06',
        instrument: 'stock',
        symbol: 'TATA',
        side: 'buy',
        quantity: 10,
        entryPricePaise: 50_000,
        exitPricePaise: 46_000,
        chargesPaise: 2_000,
        realizedPnlPaise: -42_000, // -420 INR (intraday)
        tag: 'intraday',
        createdAt: '2026-06-06T14:00:00.000Z',
      },
    ];

    const summary = analyzeTrades({
      trades,
      monthlyTradingCapPaise: 300_000, // ₹3,000 cap
      monthlyMaxLossPaise: 60_000, // ₹600 limit -> breached (-720 net)
      currentMonthKey: '2026-06',
      todayIso: '2026-06-06',
    });

    expect(summary.totalPnlPaise).toBe(-72_000);
    expect(summary.totalChargesPaise).toBe(12_000);
    expect(summary.grossPnlPaise).toBe(-60_000);
    expect(summary.totalProfitPaise).toBe(95_000);
    expect(summary.totalLossPaise).toBe(167_000);
    expect(summary.monthPnlPaise).toBe(-72_000);
    expect(summary.todayPnlPaise).toBe(-42_000);
    expect(summary.winCount).toBe(1);
    expect(summary.lossCount).toBe(2);
    expect(summary.winRatePercent).toBe(33);
    expect(summary.avgWinPaise).toBe(95_000);
    expect(summary.avgLossPaise).toBe(83_500);
    expect(summary.biggestWinPaise).toBe(95_000);
    expect(summary.biggestLossPaise).toBe(125_000);
    expect(summary.lossLimitReached).toBe(true);
    expect(summary.capitalLostPercent).toBe(24);
    expect(summary.cumulativeSeries.map((c) => c.cumulativePnlPaise)).toEqual([
      95_000,
      -30_000,
      -72_000,
    ]);
    expect(summary.monthlyBars).toHaveLength(6);
    expect(summary.insights.some((i) => i.includes('intraday'))).toBe(true);
    expect(summary.insights.some((i) => i.includes('Stop trading'))).toBe(true);
  });

  it('builds Monday-start monthly trading calendar with daily net/gross P&L and month totals', () => {
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
    expect(shiftMonthKey('2026-10', 1)).toBe('2026-11');

    // October 1, 2026 is a Thursday -> 3 leading empty cells (MON, TUE, WED)
    const trades: TradeEntry[] = [
      {
        id: 'oct-1',
        date: '2026-10-08',
        instrument: 'fno',
        symbol: 'NIFTY',
        side: 'buy',
        quantity: 1,
        entryPricePaise: 10_000,
        exitPricePaise: 12_500,
        chargesPaise: 5_000,
        realizedPnlPaise: 210_925,
        tag: 'intraday',
        createdAt: '2026-10-08T10:00:00Z',
      },
      {
        id: 'oct-2',
        date: '2026-10-14',
        instrument: 'fno',
        symbol: 'BANKNIFTY',
        side: 'buy',
        quantity: 1,
        entryPricePaise: 10_000,
        exitPricePaise: 8_000,
        chargesPaise: 4_000,
        realizedPnlPaise: -200_000,
        tag: 'intraday',
        createdAt: '2026-10-14T11:00:00Z',
      },
      {
        id: 'oct-3',
        date: '2026-10-14',
        instrument: 'stock',
        symbol: 'WIPRO',
        side: 'buy',
        quantity: 1,
        entryPricePaise: 10_000,
        exitPricePaise: 8_000,
        chargesPaise: 1_000,
        realizedPnlPaise: -204_625,
        tag: 'intraday',
        createdAt: '2026-10-14T12:00:00Z',
      },
    ];

    const cal = buildMonthlyTradeCalendar({
      trades,
      monthKey: '2026-10',
    });

    expect(cal.monthLabel).toBe('October 2026');
    expect(cal.tradeCount).toBe(3);
    expect(cal.netPnlPaise).toBe(-193_700);
    expect(cal.chargesPaise).toBe(10_000);
    expect(cal.grossPnlPaise).toBe(-183_700);
    expect(cal.winDays).toBe(1);
    expect(cal.lossDays).toBe(1);

    // First week: Mon(null), Tue(null), Wed(null), Thu(day 1)
    expect(cal.weeks[0]?.slice(0, 3)).toEqual([null, null, null]);
    expect(cal.weeks[0]?.[3]?.day).toBe(1);

    const flatDays = cal.weeks.flat().filter((d): d is NonNullable<typeof d> => d !== null);
    const oct14 = flatDays.find((d) => d.dateIso === '2026-10-14');
    expect(oct14?.tradeCount).toBe(2);
    expect(oct14?.netPnlPaise).toBe(-404_625);
    expect(oct14?.grossPnlPaise).toBe(-399_625);
  });

  it('filters trades by all_time, this_week, this_month, this_year, and custom range presets', () => {
    const makeTrade = (id: string, date: string): TradeEntry => ({
      id,
      date,
      instrument: 'stock',
      symbol: id.toUpperCase(),
      side: 'buy',
      quantity: 1,
      entryPricePaise: 10_000,
      exitPricePaise: 12_000,
      chargesPaise: 100,
      realizedPnlPaise: 1_900,
      tag: 'intraday',
      createdAt: `${date}T10:00:00Z`,
    });

    const sampleTrades = [
      makeTrade('t_prev_yr', '2025-12-20'),
      makeTrade('t_oct', '2026-10-15'),
      makeTrade('t_dec_1', '2026-12-01'),
      makeTrade('t_week_mon', '2026-12-07'),
      makeTrade('t_week_tue', '2026-12-08'),
    ];

    // Dec 8, 2026 is Tuesday -> week is 2026-12-07 (Mon) .. 2026-12-13 (Sun)
    expect(
      getPresetDateBounds({ preset: 'this_week', todayIso: '2026-12-08' })
    ).toEqual({ startIso: '2026-12-07', endIso: '2026-12-13' });

    expect(
      filterTradesByDateRange({
        trades: sampleTrades,
        preset: 'all_time',
        todayIso: '2026-12-08',
      })
    ).toHaveLength(5);

    expect(
      filterTradesByDateRange({
        trades: sampleTrades,
        preset: 'this_week',
        todayIso: '2026-12-08',
      }).map((t) => t.id)
    ).toEqual(['t_week_mon', 't_week_tue']);

    expect(
      filterTradesByDateRange({
        trades: sampleTrades,
        preset: 'this_month',
        todayIso: '2026-12-08',
      }).map((t) => t.id)
    ).toEqual(['t_dec_1', 't_week_mon', 't_week_tue']);

    expect(
      filterTradesByDateRange({
        trades: sampleTrades,
        preset: 'this_year',
        todayIso: '2026-12-08',
      }).map((t) => t.id)
    ).toEqual(['t_oct', 't_dec_1', 't_week_mon', 't_week_tue']);

    // Custom range handles reversed inputs gracefully
    expect(
      filterTradesByDateRange({
        trades: sampleTrades,
        preset: 'custom',
        todayIso: '2026-12-08',
        customStartIso: '2026-12-07',
        customEndIso: '2026-10-01',
      }).map((t) => t.id)
    ).toEqual(['t_oct', 't_dec_1', 't_week_mon']);
  });

  it('summarizes long-term holdings portfolio, total gain, and allocation percentages', () => {
    const holdings: Holding[] = [
      {
        id: 'h1',
        name: 'Nifty 50 Index Fund',
        type: 'mutual_fund_sip',
        investedPaise: 500_000,
        currentValuePaise: 600_000,
        sipDayOfMonth: 10,
        updatedAt: '2026-06-01T00:00:00.000Z',
      },
      {
        id: 'h2',
        name: 'SBI Bank FD',
        type: 'fd',
        investedPaise: 400_000,
        currentValuePaise: 400_000,
        updatedAt: '2026-06-01T00:00:00.000Z',
      },
    ];

    const summary = summarizeHoldings(holdings);
    expect(summary.totalInvestedPaise).toBe(900_000);
    expect(summary.totalCurrentValuePaise).toBe(1_000_000);
    expect(summary.gainPaise).toBe(100_000);
    expect(summary.gainPercent).toBe(11.1);
    expect(summary.allocationSlices).toHaveLength(2);
    expect(summary.allocationSlices[0]?.type).toBe('mutual_fund_sip');
    expect(summary.allocationSlices[0]?.percent).toBe(60);
    expect(summary.allocationSlices[1]?.percent).toBe(40);
  });

  it('computes next SIP reminder date accurately', () => {
    const onDue = getNextSipDueInfo(10, new Date(2026, 5, 10));
    expect(onDue.daysLeft).toBe(0);
    expect(onDue.label).toContain('Due today');

    const beforeDue = getNextSipDueInfo(15, new Date(2026, 5, 10));
    expect(beforeDue.daysLeft).toBe(5);
  });

  it('estimates monthly spend and schedule labels for daily bank plans and monthly SIPs', () => {
    const dailyPlan: Holding = {
      id: 'hd1',
      name: 'HDFC Daily Gold',
      type: 'daily_plan',
      cadence: 'daily',
      installmentPaise: 20_000, // ₹200/day
      accountName: 'HDFC Bank',
      investedPaise: 0,
      currentValuePaise: 0,
      updatedAt: '2026-06-01T00:00:00.000Z',
    };
    const monthlySip: Holding = {
      id: 'hm1',
      name: 'Nifty 50 SIP',
      type: 'mutual_fund_sip',
      cadence: 'monthly',
      installmentPaise: 500_000, // ₹5,000/mo
      sipDayOfMonth: 15,
      accountName: 'SBI',
      investedPaise: 500_000,
      currentValuePaise: 520_000,
      updatedAt: '2026-06-01T00:00:00.000Z',
    };

    expect(estimateMonthlyInvestmentPaise(dailyPlan)).toBe(600_000);
    expect(estimateMonthlyInvestmentPaise(monthlySip)).toBe(500_000);
    expect(getInvestmentPlanScheduleLabel(dailyPlan)).toContain('Daily');
    expect(getInvestmentPlanScheduleLabel(dailyPlan)).toContain('HDFC Bank');
    expect(
      getInvestmentPlanScheduleLabel(monthlySip, new Date(2026, 5, 10))
    ).toContain('SIP Day 15 • in 5d');
  });

  it('tracks per-day and per-month Paid / Not Paid status strips for daily plans and SIPs', () => {
    const dailyPlan: Holding = {
      id: 'hd-status',
      name: 'Daily Bank RD',
      type: 'daily_plan',
      cadence: 'daily',
      installmentPaise: 50_000,
      investedPaise: 100_000,
      currentValuePaise: 100_000,
      paidDates: ['2026-12-08', '2026-12-09'],
      skippedDates: ['2026-12-10'],
      lastContributionDate: '2026-12-09',
      updatedAt: '2026-12-10T00:00:00.000Z',
    };

    expect(getHoldingDateStatus(dailyPlan, '2026-12-08')).toBe('paid');
    expect(getHoldingDateStatus(dailyPlan, '2026-12-10')).toBe('not_paid');
    expect(getHoldingDateStatus(dailyPlan, '2026-12-07')).toBe('pending');
    expect(getHoldingPeriodStatus(dailyPlan, '2026-12-10')).toBe('not_paid');

    const dayStrip = getHoldingRecentDayStrip(dailyPlan, 7, '2026-12-10');
    expect(dayStrip).toHaveLength(7);
    expect(dayStrip[6]?.dateIso).toBe('2026-12-10');
    expect(dayStrip[6]?.status).toBe('not_paid');
    expect(dayStrip[5]?.status).toBe('paid');

    const monthlySip: Holding = {
      id: 'hs-status',
      name: 'Parag Parikh SIP',
      type: 'mutual_fund_sip',
      cadence: 'monthly',
      installmentPaise: 500_000,
      sipDayOfMonth: 10,
      investedPaise: 1_000_000,
      currentValuePaise: 1_050_000,
      paidDates: ['2026-10-10', '2026-12-10'],
      skippedDates: ['2026-11-10'],
      lastContributionDate: '2026-12-10',
      updatedAt: '2026-12-10T00:00:00.000Z',
    };

    expect(getHoldingPeriodStatus(monthlySip, '2026-12-10')).toBe('paid');
    expect(getHoldingPeriodStatus(monthlySip, '2026-11-15')).toBe('not_paid');

    const monthStrip = getHoldingRecentMonthStrip(monthlySip, 4, '2026-12-10');
    expect(monthStrip.map((m) => [m.label, m.status])).toEqual([
      ['Sep', 'pending'],
      ['Oct', 'paid'],
      ['Nov', 'not_paid'],
      ['Dec', 'paid'],
    ]);
  });
});

