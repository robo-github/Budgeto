import { toISODateString } from '@/lib/formatters';
import { Expense, GigDetails, IncomeEntry } from '@/types';

export interface GigDailyPoint {
  date: string;
  label: string;
  netPaise: number;
}

export interface GigSummary {
  entryCount: number;
  totalGrossPaise: number;
  totalTipsPaise: number;
  totalFuelPaise: number;
  totalVehicleExpensesPaise: number;
  totalTaxSetAsidePaise: number;
  netProfitPaise: number;
  totalHours: number;
  totalKm: number;
  netPerHourPaise: number;
  netPerDayPaise: number;
  weeklyNetPaise: number;
  dailyBreakdown: GigDailyPoint[];
}

/**
 * Net earnings for a single delivery/gig log before general vehicle maintenance expenses.
 */
export function calculateGigEntryNetPaise(details: GigDetails): number {
  return Math.max(
    0,
    Math.round(details.earningsPaise) +
      Math.round(details.tipsPaise) -
      Math.round(details.fuelCostPaise)
  );
}

/**
 * Aggregates gig/delivery income, tips, fuel, hours, km, and vehicle expenses
 * to report true net profit, per-hour rate, per-day average, and 7-day trend.
 */
export function calculateGigSummary(
  incomes: IncomeEntry[],
  expenses: Expense[],
  referenceDate: Date = new Date()
): GigSummary {
  const gigIncomes = incomes.filter(
    (inc) => inc.source === 'gig' && inc.gigDetails
  );
  const vehicleExpenses = expenses.filter((e) => e.isVehicleCost);

  let totalGrossPaise = 0;
  let totalTipsPaise = 0;
  let totalFuelPaise = 0;
  let totalTaxSetAsidePaise = 0;
  let totalHours = 0;
  let totalKm = 0;

  const netByDate = new Map<string, number>();
  const activeDates = new Set<string>();

  for (const inc of gigIncomes) {
    const details = inc.gigDetails!;
    const entryNet = calculateGigEntryNetPaise(details);
    totalGrossPaise += details.earningsPaise;
    totalTipsPaise += details.tipsPaise;
    totalFuelPaise += details.fuelCostPaise;
    totalTaxSetAsidePaise += details.taxSetAsidePaise;
    totalHours += details.hoursWorked;
    totalKm += details.distanceKm;

    activeDates.add(inc.date);
    netByDate.set(inc.date, (netByDate.get(inc.date) ?? 0) + entryNet);
  }

  let totalVehicleExpensesPaise = 0;
  for (const exp of vehicleExpenses) {
    totalVehicleExpensesPaise += exp.amountPaise;
    netByDate.set(exp.date, (netByDate.get(exp.date) ?? 0) - exp.amountPaise);
  }

  const netProfitPaise =
    totalGrossPaise +
    totalTipsPaise -
    totalFuelPaise -
    totalVehicleExpensesPaise;

  const netPerHourPaise =
    totalHours > 0 ? Math.round(netProfitPaise / totalHours) : 0;

  const netPerDayPaise =
    activeDates.size > 0 ? Math.round(netProfitPaise / activeDates.size) : 0;

  const dailyBreakdown: GigDailyPoint[] = [];
  let weeklyNetPaise = 0;

  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(referenceDate);
    d.setDate(referenceDate.getDate() - i);
    const iso = toISODateString(d);
    const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
    const dayNet = netByDate.get(iso) ?? 0;
    weeklyNetPaise += dayNet;
    dailyBreakdown.push({ date: iso, label, netPaise: dayNet });
  }

  return {
    entryCount: gigIncomes.length,
    totalGrossPaise,
    totalTipsPaise,
    totalFuelPaise,
    totalVehicleExpensesPaise,
    totalTaxSetAsidePaise,
    netProfitPaise,
    totalHours,
    totalKm,
    netPerHourPaise,
    netPerDayPaise,
    weeklyNetPaise,
    dailyBreakdown,
  };
}

