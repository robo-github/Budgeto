import {
  calculateGigEntryNetPaise,
  calculateGigSummary,
} from '@/lib/calculations/gig';
import { calculateSmartSplit } from '@/lib/calculations/split';
import { Expense, IncomeEntry } from '@/types';

describe('Gig / Delivery earnings and net profit math', () => {
  test('computes net per entry, per hour, per day, and deducts vehicle costs', () => {
    const refDate = new Date('2026-12-02T12:00:00');
    const gigEntries: IncomeEntry[] = [
      {
        id: 'gig-1',
        amountPaise: 90_000, // net 900
        source: 'gig',
        date: '2026-12-02',
        gigDetails: {
          platform: 'Swiggy',
          earningsPaise: 100_000,
          tipsPaise: 10_000,
          fuelCostPaise: 20_000,
          hoursWorked: 6,
          distanceKm: 62,
          taxSetAsidePaise: 9_000,
        },
        splitSnapshot: calculateSmartSplit({
          amountPaise: 90_000,
          ratio: { needs: 50, wants: 30, savings: 20 },
          isVariableIncome: true,
          taxSetAsidePercent: 10,
        }),
        createdAt: '2026-12-02T11:00:00Z',
      },
      {
        id: 'gig-2',
        amountPaise: 60_000,
        source: 'gig',
        date: '2026-12-01',
        gigDetails: {
          platform: 'Zomato',
          earningsPaise: 70_000,
          tipsPaise: 5_000,
          fuelCostPaise: 15_000,
          hoursWorked: 4,
          distanceKm: 40,
          taxSetAsidePaise: 6_000,
        },
        splitSnapshot: calculateSmartSplit({
          amountPaise: 60_000,
          ratio: { needs: 50, wants: 30, savings: 20 },
          isVariableIncome: true,
          taxSetAsidePercent: 10,
        }),
        createdAt: '2026-12-01T21:00:00Z',
      },
    ];

    const expenses: Expense[] = [
      {
        id: 'veh-1',
        amountPaise: 30_000, // ₹300 oil change
        bucketId: 'bucket-needs',
        categoryId: 'cat-transport',
        date: '2026-12-02',
        isVehicleCost: true,
        createdAt: '2026-12-02T10:00:00Z',
      },
    ];

    expect(calculateGigEntryNetPaise(gigEntries[0]!.gigDetails!)).toBe(90_000);

    const summary = calculateGigSummary(gigEntries, expenses, refDate);
    // (1000+100-200) + (700+50-150) - 300 vehicle = 1200 rupees = 120_000 paise
    expect(summary.netProfitPaise).toBe(120_000);
    expect(summary.totalHours).toBe(10);
    expect(summary.netPerHourPaise).toBe(12_000);
    expect(summary.netPerDayPaise).toBe(60_000);
    expect(summary.dailyBreakdown).toHaveLength(7);
  });
});

