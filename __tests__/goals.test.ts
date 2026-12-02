import {
  allocateSavingsAcrossGoals,
  calculateInflationAdjustedGoal,
  computeEmergencyFundTargetPaise,
  getGoalTrackStatus,
} from '@/lib/calculations';
import { createDefaultSettings } from '@/repositories/seed';
import { Goal, Loan } from '@/types';

describe('Goal calculations, 3-month emergency rule & inflation projection', () => {
  it('computes 3-month emergency fund target from fixed needs + active EMIs', () => {
    const settings = {
      ...createDefaultSettings(),
      fixedMonthlyExpenses: [
        { id: 'f1', name: 'Rent', amountPaise: 500_000, icon: 'home' },
        { id: 'f2', name: 'Food', amountPaise: 250_000, icon: 'utensils' },
      ],
    };

    const loans: Loan[] = [
      {
        id: 'loan-1',
        name: 'Bike EMI',
        lender: 'Bank',
        type: 'vehicle',
        principalPaise: 2_000_000,
        annualInterestRate: 10,
        tenureMonths: 12,
        emiPaise: 150_000,
        dueDay: 5,
        startDate: '2026-01-01',
        emisPaid: 2,
        outstandingPaise: 1_500_000,
      },
      {
        id: 'loan-paid',
        name: 'Phone EMI',
        lender: 'Store',
        type: 'other',
        principalPaise: 500_000,
        annualInterestRate: 0,
        tenureMonths: 6,
        emiPaise: 100_000,
        dueDay: 10,
        startDate: '2025-01-01',
        emisPaid: 6,
        outstandingPaise: 0, // finished -> ignored
      },
    ];

    // (500,000 + 250,000 + 150,000) * 3 = 2,700,000
    expect(computeEmergencyFundTargetPaise({ settings, loans })).toBe(2_700_000);
  });

  it('falls back to 3x needs split ratio when fixed needs and EMIs are empty', () => {
    const settings = {
      ...createDefaultSettings(),
      defaultMonthlyIncomePaise: 2_000_000, // ₹20,000
      splitRatio: { needs: 50, wants: 30, savings: 20 },
      fixedMonthlyExpenses: [],
    };
    // 50% of 2,000,000 = 1,000,000 -> x 3 = 3,000,000
    expect(computeEmergencyFundTargetPaise({ settings, loans: [] })).toBe(
      3_000_000
    );
  });

  it('calculates inflation-adjusted goal deadline cost and monthly saving', () => {
    const now = new Date(Date.UTC(2026, 0, 1));
    const twoYearsOut = '2028-01-01'; // 730 days (~2.00 years)

    const withInflation = calculateInflationAdjustedGoal({
      targetPaise: 10_000_000, // ₹1,00,000
      savedPaise: 2_000_000, // ₹20,000
      deadlineIso: twoYearsOut,
      inflationEnabled: true,
      annualInflationPercent: 6,
      now,
    });

    const withoutInflation = calculateInflationAdjustedGoal({
      targetPaise: 10_000_000,
      savedPaise: 2_000_000,
      deadlineIso: twoYearsOut,
      inflationEnabled: false,
      annualInflationPercent: 6,
      now,
    });

    // ~10,000,000 * 1.06^2 ≈ 11,236,000 paise
    expect(withInflation.futureTargetPaise).toBeGreaterThan(11_200_000);
    expect(withInflation.futureTargetPaise).toBeLessThan(11_270_000);
    expect(withInflation.inflationPremiumPaise).toBe(
      withInflation.futureTargetPaise - 10_000_000
    );
    expect(withInflation.adjustedMonthlySavingPaise).toBeGreaterThan(
      withoutInflation.adjustedMonthlySavingPaise
    );
    expect(withoutInflation.futureTargetPaise).toBe(10_000_000);
    expect(withoutInflation.inflationPremiumPaise).toBe(0);
  });

  it('allocates savings prioritizing Emergency Fund first when rule is enabled, then priority & deadline', () => {
    const goals: Goal[] = [
      {
        id: 'goal-low',
        name: 'Trip',
        icon: 'plane',
        targetPaise: 500_000,
        savedPaise: 0,
        deadline: '2026-07-01',
        priority: 'low',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'goal-high-late',
        name: 'Certification',
        icon: 'graduation-cap',
        targetPaise: 400_000,
        savedPaise: 100_000,
        deadline: '2026-12-01',
        priority: 'high',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'goal-ef',
        name: 'Emergency Fund',
        icon: 'shield-check',
        targetPaise: 600_000,
        savedPaise: 200_000, // shortfall 400,000
        deadline: '2027-01-01',
        priority: 'medium',
        isEmergencyFund: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    const plan = allocateSavingsAcrossGoals({
      savingsPaise: 550_000,
      goals,
      emergencyFundRuleEnabled: true,
      emergencyTargetPaise: 600_000,
    });

    expect(plan.allocations).toEqual([
      {
        goalId: 'goal-ef',
        goalName: 'Emergency Fund',
        amountPaise: 400_000,
      },
      {
        goalId: 'goal-high-late',
        goalName: 'Certification',
        amountPaise: 150_000,
      },
    ]);
    expect(plan.totalAllocatedPaise).toBe(550_000);
    expect(plan.unallocatedPaise).toBe(0);
  });

  it('evaluates goal track status accurately across completed, ahead, and behind states', () => {
    const now = new Date('2026-07-01T00:00:00.000Z'); // ~50% through year
    const completedGoal: Goal = {
      id: 'g1',
      name: 'Done',
      icon: 'target',
      targetPaise: 100_000,
      savedPaise: 100_000,
      deadline: '2027-01-01',
      priority: 'medium',
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const aheadGoal: Goal = {
      ...completedGoal,
      id: 'g2',
      savedPaise: 75_000, // 75% vs 50% time
    };
    const behindGoal: Goal = {
      ...completedGoal,
      id: 'g3',
      savedPaise: 20_000, // 20% vs 50% time
    };

    expect(getGoalTrackStatus(completedGoal, now)).toBe('completed');
    expect(getGoalTrackStatus(aheadGoal, now)).toBe('ahead');
    expect(getGoalTrackStatus(behindGoal, now)).toBe('behind');
  });
});
