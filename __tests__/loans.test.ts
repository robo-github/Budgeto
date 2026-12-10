import {
  calculateDebtToIncome,
  calculateEmiPaise,
  calculateOutstandingAfterPayments,
  comparePayoffStrategies,
  generateAmortizationSchedule,
  getCreditCardSummary,
  getLoanDueStatus,
  isCreditCardLoan,
  isLoanMonthSkipped,
  simulateLoanPrepayment,
} from '@/lib/calculations/loans';
import { Loan } from '@/types';

describe('Loan EMI, amortization, due dates, DTI, and debt payoff strategies', () => {
  test('calculates standard reducing-balance EMI and 0% interest-free EMI', () => {
    // ₹1,00,000 at 12% p.a. for 12 months => ~₹8,885 (888488 paise)
    const emi = calculateEmiPaise(10_000_000, 12, 12);
    expect(emi).toBe(888_488);

    // 0% EMI: ₹12,000 over 6 months => ₹2,000
    expect(calculateEmiPaise(1_200_000, 0, 6)).toBe(200_000);
  });

  test('generates full amortization schedule reaching zero balance', () => {
    const schedule = generateAmortizationSchedule({
      principalPaise: 10_000_000,
      annualInterestRate: 12,
      tenureMonths: 12,
      dueDay: 5,
      startDate: '2026-01-05',
    });

    expect(schedule).toHaveLength(12);
    expect(schedule[0]!.interestPaise).toBe(100_000); // 1% of ₹1,00,000
    expect(schedule[11]!.closingBalancePaise).toBe(0);

    const midOutstanding = calculateOutstandingAfterPayments({
      principalPaise: 10_000_000,
      annualInterestRate: 12,
      tenureMonths: 12,
      paymentsMade: 6,
    });
    expect(midOutstanding).toBe(schedule[5]!.closingBalancePaise);
  });

  test('handles month-end due dates (31st in Feb/Apr) and overdue detection', () => {
    const loan: Loan = {
      id: 'l1',
      name: 'Credit Card EMI',
      lender: 'SBI',
      type: 'credit_card',
      principalPaise: 1_200_000,
      annualInterestRate: 0,
      tenureMonths: 6,
      emiPaise: 200_000,
      dueDay: 31,
      startDate: '2026-01-31',
      emisPaid: 1,
      outstandingPaise: 1_000_000,
    };

    const febDue = getLoanDueStatus(loan, new Date('2026-02-28T09:00:00'));
    expect(febDue.dueDateIso).toBe('2026-02-28');
    expect(febDue.status).toBe('due_today');

    const marchOverdue = getLoanDueStatus(loan, new Date('2026-04-10T09:00:00'));
    expect(marchOverdue.status).toBe('upcoming');
    expect(marchOverdue.daysLeft).toBe(20); // Apr has 30 days

    const overdue = getLoanDueStatus(
      { ...loan, dueDay: 5 },
      new Date('2026-12-09T09:00:00')
    );
    expect(overdue.status).toBe('overdue');
    expect(overdue.daysOverdue).toBe(4);
  });

  test('computes debt-to-income ratio color bands', () => {
    expect(calculateDebtToIncome(300_000, 1_500_000)).toEqual({
      ratio: 0.2,
      percent: 20,
      tone: 'green',
    });
    expect(calculateDebtToIncome(525_000, 1_500_000)).toEqual({
      ratio: 0.35,
      percent: 35,
      tone: 'amber',
    });
    expect(calculateDebtToIncome(750_000, 1_500_000)).toEqual({
      ratio: 0.5,
      percent: 50,
      tone: 'red',
    });
  });

  test('compares Avalanche vs Snowball and simulates prepayment savings', () => {
    const loans: Loan[] = [
      {
        id: 'high-rate',
        name: 'Personal Loan',
        lender: 'ICICI',
        type: 'personal',
        principalPaise: 10_000_000,
        annualInterestRate: 16,
        tenureMonths: 24,
        emiPaise: calculateEmiPaise(10_000_000, 16, 24),
        dueDay: 5,
        startDate: '2026-01-05',
        emisPaid: 0,
        outstandingPaise: 10_000_000,
      },
      {
        id: 'small-low-rate',
        name: 'Course EMI',
        lender: 'Axis',
        type: 'course',
        principalPaise: 3_000_000,
        annualInterestRate: 8,
        tenureMonths: 12,
        emiPaise: calculateEmiPaise(3_000_000, 8, 12),
        dueDay: 10,
        startDate: '2026-01-10',
        emisPaid: 0,
        outstandingPaise: 3_000_000,
      },
    ];

    const comparison = comparePayoffStrategies(
      loans,
      200_000, // +₹2,000 extra/month
      new Date('2026-12-01')
    );

    expect(comparison.avalanche.interestSavedPaise).toBeGreaterThan(
      comparison.snowball.interestSavedPaise
    );
    expect(comparison.avalanche.monthsSaved).toBeGreaterThan(0);
    expect(comparison.recommendedStrategy).toBe('avalanche');

    const prepay = simulateLoanPrepayment(
      loans[0]!,
      200_000,
      new Date('2026-12-01')
    );
    expect(prepay.monthsSaved).toBeGreaterThan(0);
    expect(prepay.interestSavedPaise).toBeGreaterThan(0);
  });

  test('computes yearly loan due status across exact due month and day', () => {
    const yearlyLoan: Loan = {
      id: 'yearly-1',
      name: 'Annual Tuition Loan',
      lender: 'SBI',
      type: 'education',
      cadence: 'yearly',
      dueMonth: 3, // March
      dueDay: 15,
      principalPaise: 2_400_000,
      annualInterestRate: 0,
      tenureMonths: 24,
      emiPaise: 1_200_000,
      startDate: '2026-01-01',
      emisPaid: 0,
      outstandingPaise: 2_400_000,
    };

    const janStatus = getLoanDueStatus(yearlyLoan, new Date('2026-01-15T09:00:00'));
    expect(janStatus.status).toBe('upcoming');
    expect(janStatus.dueDateIso).toBe('2026-03-15');
    expect(janStatus.daysLeft).toBe(59);

    const dueTodayStatus = getLoanDueStatus(yearlyLoan, new Date('2026-03-15T09:00:00'));
    expect(dueTodayStatus.status).toBe('due_today');

    const paidStatus = getLoanDueStatus(
      { ...yearlyLoan, lastPaidMonth: '2026-03' },
      new Date('2026-03-15T09:00:00')
    );
    expect(paidStatus.status).toBe('paid');
    expect(paidStatus.dueDateIso).toBe('2027-03-15');
  });

  test('summarizes credit card limit, allocated/used balance, available credit, repaid total, and repay date', () => {
    const card: Loan = {
      id: 'cc-hdfc',
      name: 'HDFC Millennia',
      lender: 'HDFC',
      type: 'credit_card',
      cadence: 'monthly',
      principalPaise: 10_000_000, // ₹1,00,000
      creditLimitPaise: 10_000_000,
      annualInterestRate: 0,
      tenureMonths: 1,
      emiPaise: 500_000, // ₹5,000 min/planned
      dueDay: 15,
      startDate: '2026-11-01',
      emisPaid: 1,
      outstandingPaise: 2_500_000, // ₹25,000 used now
      totalRepaidPaise: 1_500_000, // ₹15,000 repaid so far
      lastPaidAmountPaise: 1_000_000, // ₹10,000 last repay
      lastPaidDate: '2026-12-08',
      repaymentHistory: [
        {
          id: 'rep-1',
          amountPaise: 1_000_000,
          date: '2026-12-08',
          mode: 'custom',
          note: 'UPI bill pay',
        },
      ],
    };

    expect(isCreditCardLoan(card)).toBe(true);
    expect(getCreditCardSummary(card)).toEqual({
      limitPaise: 10_000_000,
      usedPaise: 2_500_000,
      availablePaise: 7_500_000,
      utilizationPercent: 25,
      totalRepaidPaise: 1_500_000,
      repaidPercent: 38, // 15L repaid out of 40L cycle
      lastPaidAmountPaise: 1_000_000,
      lastPaidDate: '2026-12-08',
    });

    expect(
      isLoanMonthSkipped({ ...card, skippedMonths: ['2026-12'] }, '2026-12')
    ).toBe(true);
    expect(
      isLoanMonthSkipped(
        { ...card, skippedMonths: ['2026-12'], lastPaidMonth: '2026-12' },
        '2026-12'
      )
    ).toBe(false);
  });
});

