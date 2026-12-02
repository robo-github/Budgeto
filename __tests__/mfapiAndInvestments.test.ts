import {
  convertFxAmount,
  FxRatesPayload,
  normalizeMfapiHistory,
  parseMfapiDateToIso,
} from '@/lib/api';
import {
  calculateFdMaturity,
  calculateRdMaturity,
  computeFundTrailingReturns,
  computeXirrPercent,
  findNavOnOrAfter,
  simulateLumpSum,
  simulateRealSip,
} from '@/lib/calculations';

describe('MFAPI NAV parsing, Real SIP, XIRR, Holiday Fallback & FD/RD/FX', () => {
  it('parses dd-mm-yyyy dates safely and rejects invalid/malformed NAV rows', () => {
    expect(parseMfapiDateToIso('05-01-2025')).toBe('2025-01-05');
    expect(parseMfapiDateToIso('31-02-2025')).toBeNull();
    expect(parseMfapiDateToIso('invalid')).toBeNull();

    const normalized = normalizeMfapiHistory(120716, {
      meta: { scheme_name: 'Nifty 50 Index Example' },
      data: [
        { date: '10-01-2025', nav: '125.50' },
        { date: '08-01-2025', nav: '120.00' },
        { date: '09-01-2025', nav: 'N.A.' }, // bad NAV skipped
        { date: 'bad-date', nav: '121.00' }, // bad date skipped
      ],
    });

    expect(normalized.navAsc).toEqual([
      { dateIso: '2025-01-08', nav: 120 },
      { dateIso: '2025-01-10', nav: 125.5 },
    ]);
  });

  it('handles market holiday fallback by picking next available NAV date', () => {
    const navAsc = [
      { dateIso: '2025-01-03', nav: 100 },
      // Jan 4 & 5 are weekend holidays -> missing
      { dateIso: '2025-01-06', nav: 102 },
      { dateIso: '2025-01-10', nav: 105 },
    ];

    expect(findNavOnOrAfter(navAsc, '2025-01-04')).toEqual({
      dateIso: '2025-01-06',
      nav: 102,
    });
    expect(findNavOnOrAfter(navAsc, '2025-01-06')).toEqual({
      dateIso: '2025-01-06',
      nav: 102,
    });
    expect(findNavOnOrAfter(navAsc, '2025-01-11')).toBeNull();
  });

  it('computes accurate SIP unit allocation, final value, gain, and annualized XIRR', () => {
    // 3 monthly SIPs of ₹1,000 (100,000p):
    // Month 1 (2025-01-05 holiday -> 2025-01-06 @ ₹100) -> 10 units
    // Month 2 (2025-02-05 @ ₹125) -> 8 units
    // Month 3 (2025-03-05 @ ₹100) -> 10 units
    // Total units = 28, latest NAV (2025-04-05) = ₹120 -> ₹3,360 (336,000p) on ₹3,000 invested
    const navAsc = [
      { dateIso: '2025-01-06', nav: 100 },
      { dateIso: '2025-02-05', nav: 125 },
      { dateIso: '2025-03-05', nav: 100 },
      { dateIso: '2025-04-04', nav: 120 },
    ];

    const sip = simulateRealSip({
      navAsc,
      monthlyAmountPaise: 100_000,
      startDateIso: '2025-01-05',
    });

    expect(sip).not.toBeNull();
    expect(sip?.installmentsCount).toBe(3);
    expect(sip?.totalUnits).toBeCloseTo(28, 4);
    expect(sip?.investedPaise).toBe(300_000);
    expect(sip?.currentValuePaise).toBe(336_000);
    expect(sip?.gainPaise).toBe(36_000);
    expect(sip?.xirrPercent).toBeGreaterThan(20);
  });

  it('computes exact annual XIRR for a known 1-year doubling & handles missing data gracefully', () => {
    const xirr = computeXirrPercent([
      { dateIso: '2025-01-01', amount: -1000 },
      { dateIso: '2026-01-01', amount: 1120 },
    ]);
    expect(xirr).toBeCloseTo(12.0, 1);
    expect(computeXirrPercent([])).toBeNull();
    expect(computeXirrPercent([{ dateIso: '2025-01-01', amount: -500 }])).toBeNull();
  });

  it('simulates lump sum investment and trailing 1Y/3Y/5Y returns', () => {
    const navAsc = [
      { dateIso: '2021-06-01', nav: 100 },
      { dateIso: '2023-06-01', nav: 130 },
      { dateIso: '2025-06-01', nav: 170 },
      { dateIso: '2026-06-01', nav: 200 }, // 5y: 2x (~14.87% CAGR), 3y: 200/130 (~15.44%), 1y: 200/170 (17.65%)
    ];

    const lump = simulateLumpSum({
      navAsc,
      amountPaise: 1_000_000, // ₹10,000
      startDateIso: '2021-06-01',
    });
    expect(lump?.currentValuePaise).toBe(2_000_000);
    expect(lump?.gainPaise).toBe(1_000_000);
    expect(lump?.cagrPercent).toBeCloseTo(14.87, 1);

    const trailing = computeFundTrailingReturns(navAsc);
    expect(trailing.return1YPercent).toBeCloseTo(17.65, 1);
    expect(trailing.return3YPercent).toBeCloseTo(15.44, 1);
    expect(trailing.return5YPercent).toBeCloseTo(14.87, 1);
  });

  it('computes FD/RD maturity & Frankfurter FX conversion', () => {
    const fd = calculateFdMaturity({
      principalPaise: 10_000_000, // ₹1,00,000
      annualRatePercent: 7.0,
      tenureMonths: 12,
    });
    expect(fd.maturityAmountPaise).toBeGreaterThan(10_700_000);
    expect(fd.interestEarnedPaise).toBe(fd.maturityAmountPaise - 10_000_000);

    const rd = calculateRdMaturity({
      monthlyDepositPaise: 500_000, // ₹5,000/mo x 12
      annualRatePercent: 7.0,
      tenureMonths: 12,
    });
    expect(rd.totalDepositedPaise).toBe(6_000_000);
    expect(rd.maturityAmountPaise).toBeGreaterThan(6_200_000);

    const fx: FxRatesPayload = {
      amount: 1,
      base: 'USD',
      date: '2026-06-01',
      rates: { USD: 1, INR: 84.5, EUR: 0.92 },
    };
    expect(convertFxAmount(100, 'USD', 'INR', fx)).toBeCloseTo(8450, 2);
    expect(convertFxAmount(845, 'INR', 'USD', fx)).toBeCloseTo(10, 2);
  });
});

