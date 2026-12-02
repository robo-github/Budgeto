import { formatCurrency, paiseToRupees, toMonthKey } from '@/lib/formatters';
import { Bucket, Category, Expense, Goal, IncomeEntry, Loan } from '@/types';

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  incomePaise: number;
  expensePaise: number;
  savingsPaise: number;
  savingsRatePercent: number;
}

export interface CategorySpendSlice {
  categoryId: string;
  categoryName: string;
  color: string;
  totalPaise: number;
  percent: number;
}

const MONTH_NAMES = [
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

const SLICE_COLORS = [
  '#383BFF',
  '#6729FF',
  '#97B2FF',
  '#10B981',
  '#F59E0B',
  '#BAAEFF',
  '#EF4444',
];

export function getRecentMonthKeys(
  anchorMonthKey: string,
  monthsCount: number = 6
): string[] {
  const [yStr = '2026', mStr = '1'] = anchorMonthKey.split('-');
  const y = Number.parseInt(yStr, 10);
  const m = Number.parseInt(mStr, 10) - 1;
  const out: string[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - i, 1));
    const yy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    out.push(`${yy}-${mm}`);
  }
  return out;
}

export function buildMonthlyTrendSeries(params: {
  incomes: IncomeEntry[];
  expenses: Expense[];
  anchorMonthKey: string;
  monthsCount?: number;
}): MonthlyTrendPoint[] {
  const { incomes, expenses, anchorMonthKey, monthsCount = 6 } = params;
  const keys = getRecentMonthKeys(anchorMonthKey, monthsCount);

  return keys.map((monthKey) => {
    const incomePaise = incomes
      .filter((i) => toMonthKey(i.date) === monthKey)
      .reduce((sum, i) => sum + i.amountPaise, 0);
    const expensePaise = expenses
      .filter((e) => toMonthKey(e.date) === monthKey)
      .reduce((sum, e) => sum + e.amountPaise, 0);
    const savingsPaise = incomePaise - expensePaise;
    const savingsRatePercent =
      incomePaise > 0
        ? Math.max(0, Math.round((savingsPaise / incomePaise) * 100))
        : 0;
    const [, mStr = '01'] = monthKey.split('-');
    const idx = Math.max(0, Math.min(11, Number.parseInt(mStr, 10) - 1));

    return {
      monthKey,
      label: MONTH_NAMES[idx] ?? monthKey,
      incomePaise,
      expensePaise,
      savingsPaise,
      savingsRatePercent,
    };
  });
}

export function computeCategoryBreakdown(params: {
  expenses: Expense[];
  categories: Category[];
  monthKeys?: string[];
}): CategorySpendSlice[] {
  const { expenses, categories, monthKeys } = params;
  const monthFilter = monthKeys ? new Set(monthKeys) : null;
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const totals = new Map<string, number>();
  let grandTotal = 0;

  for (const exp of expenses) {
    if (monthFilter && !monthFilter.has(toMonthKey(exp.date))) continue;
    totals.set(exp.categoryId, (totals.get(exp.categoryId) ?? 0) + exp.amountPaise);
    grandTotal += exp.amountPaise;
  }

  return Array.from(totals.entries())
    .sort(([, a], [, b]) => b - a)
    .map(([categoryId, totalPaise], idx) => ({
      categoryId,
      categoryName: catMap.get(categoryId)?.name ?? 'Other',
      color: SLICE_COLORS[idx % SLICE_COLORS.length] ?? '#383BFF',
      totalPaise,
      percent: grandTotal > 0 ? Math.round((totalPaise / grandTotal) * 100) : 0,
    }));
}

export function generateSmartInsights(params: {
  incomes: IncomeEntry[];
  expenses: Expense[];
  buckets: Bucket[];
  categories: Category[];
  loans: Loan[];
  goals: Goal[];
  currentMonthKey: string;
}): string[] {
  const { incomes, expenses, buckets, categories, loans, goals, currentMonthKey } =
    params;

  const trend = buildMonthlyTrendSeries({
    incomes,
    expenses,
    anchorMonthKey: currentMonthKey,
    monthsCount: 2,
  });
  const prevMonth = trend[0];
  const thisMonth = trend[1];

  const tips: string[] = [];

  if (!thisMonth || (thisMonth.incomePaise === 0 && thisMonth.expensePaise === 0)) {
    tips.push(
      'Log your first income or expense to unlock monthly cashflow trends and savings rate insights.'
    );
    return tips;
  }

  if (thisMonth.incomePaise > 0) {
    if (thisMonth.savingsRatePercent >= 25) {
      tips.push(
        `Strong discipline: you retained ${thisMonth.savingsRatePercent}% of this month's inflow (${formatCurrency(
          Math.max(0, thisMonth.savingsPaise)
        )}).`
      );
    } else if (thisMonth.savingsPaise > 0) {
      tips.push(
        `You saved ${thisMonth.savingsRatePercent}% of your income this month. Moving small Wants into Savings boosts your buffer faster.`
      );
    } else if (thisMonth.expensePaise > thisMonth.incomePaise) {
      tips.push(
        `Outflow exceeded inflow by ${formatCurrency(
          thisMonth.expensePaise - thisMonth.incomePaise
        )} this month. Review top discretionary categories.`
      );
    }
  }

  const wantsBucketId = buckets.find((b) => b.type === 'wants')?.id;
  if (wantsBucketId && prevMonth) {
    const thisWants = expenses
      .filter(
        (e) =>
          e.bucketId === wantsBucketId &&
          toMonthKey(e.date) === currentMonthKey
      )
      .reduce((sum, e) => sum + e.amountPaise, 0);
    const prevWants = expenses
      .filter(
        (e) =>
          e.bucketId === wantsBucketId &&
          toMonthKey(e.date) === prevMonth.monthKey
      )
      .reduce((sum, e) => sum + e.amountPaise, 0);

    if (prevWants > 0 && thisWants > 0) {
      const pctDiff = Math.round(((thisWants - prevWants) / prevWants) * 100);
      if (pctDiff >= 15) {
        tips.push(
          `Wants spending is up ${pctDiff}% compared to last month (${formatCurrency(
            thisWants
          )} vs ${formatCurrency(prevWants)}).`
        );
      } else if (pctDiff <= -10) {
        tips.push(
          `Nice trim! Wants spending is down ${Math.abs(
            pctDiff
          )}% compared to last month.`
        );
      }
    }
  }

  const topCategories = computeCategoryBreakdown({
    expenses,
    categories,
    monthKeys: [currentMonthKey],
  });
  const biggestCat = topCategories[0];
  if (biggestCat && biggestCat.percent >= 30) {
    tips.push(
      `${biggestCat.categoryName} is your largest expense category this month (${biggestCat.percent}% of total spending, ${formatCurrency(
        biggestCat.totalPaise
      )}).`
    );
  }

  const activeEmiPaise = loans
    .filter((l) => l.outstandingPaise > 0)
    .reduce((sum, l) => sum + l.emiPaise, 0);
  if (activeEmiPaise > 0 && thisMonth.incomePaise > 0) {
    const emiShare = Math.round((activeEmiPaise / thisMonth.incomePaise) * 100);
    if (emiShare > 35) {
      tips.push(
        `Monthly EMIs claim ${emiShare}% of your current month income. Use the Debt Payoff Planner to compare Avalanche vs Snowball savings.`
      );
    }
  }

  const efGoal = goals.find((g) => g.isEmergencyFund);
  if (efGoal && efGoal.targetPaise > 0 && efGoal.savedPaise < efGoal.targetPaise) {
    const efPct = Math.round((efGoal.savedPaise / efGoal.targetPaise) * 100);
    tips.push(
      `Your 3-month Emergency Fund is ${efPct}% funded (${formatCurrency(
        efGoal.targetPaise - efGoal.savedPaise
      )} remaining).`
    );
  }

  return tips.slice(0, 4);
}

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildTransactionsCsv(params: {
  incomes: IncomeEntry[];
  expenses: Expense[];
  buckets: Bucket[];
  categories: Category[];
}): string {
  const { incomes, expenses, buckets, categories } = params;
  const bucketMap = new Map(buckets.map((b) => [b.id, b.name]));
  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const rows: { date: string; line: string }[] = [];

  for (const inc of incomes) {
    const line = [
      inc.date,
      'Income',
      inc.source,
      'All Buckets',
      csvEscape(inc.note ?? ''),
      paiseToRupees(inc.amountPaise).toFixed(2),
    ].join(',');
    rows.push({ date: inc.date, line });
  }

  for (const exp of expenses) {
    const line = [
      exp.date,
      'Expense',
      csvEscape(catMap.get(exp.categoryId) ?? 'Other'),
      csvEscape(bucketMap.get(exp.bucketId) ?? 'Bucket'),
      csvEscape(exp.note ?? ''),
      (-paiseToRupees(exp.amountPaise)).toFixed(2),
    ].join(',');
    rows.push({ date: exp.date, line });
  }

  rows.sort((a, b) => b.date.localeCompare(a.date));
  return ['Date,Type,Category,Bucket,Note,AmountINR', ...rows.map((r) => r.line)].join(
    '\n'
  );
}

export function buildSummaryReportHtml(params: {
  userName: string;
  monthLabel: string;
  inflowPaise: number;
  outflowPaise: number;
  savingsRatePercent: number;
  topCategories: CategorySpendSlice[];
  insights: string[];
}): string {
  const {
    userName,
    monthLabel,
    inflowPaise,
    outflowPaise,
    savingsRatePercent,
    topCategories,
    insights,
  } = params;

  const catRows = topCategories
    .slice(0, 6)
    .map(
      (c) =>
        `<tr><td>${c.categoryName}</td><td>${c.percent}%</td><td style="text-align:right">${formatCurrency(
          c.totalPaise
        )}</td></tr>`
    )
    .join('');

  const insightItems = insights.map((tip) => `<li>${tip}</li>`).join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; padding: 28px; }
  h1 { color: #122b8e; margin-bottom: 4px; }
  .sub { color: #64748b; margin-top: 0; font-size: 13px; }
  .cards { display: flex; gap: 12px; margin: 18px 0; }
  .card { flex: 1; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; background: #f8fafc; }
  .label { font-size: 11px; color: #64748b; text-transform: uppercase; }
  .val { font-size: 18px; font-weight: 700; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 8px 4px; text-align: left; font-size: 13px; }
  .foot { margin-top: 28px; font-size: 11px; color: #64748b; }
</style>
</head>
<body>
  <h1>Budgeto Financial Summary</h1>
  <p class="sub">${userName} • Period: ${monthLabel}</p>
  <div class="cards">
    <div class="card"><div class="label">Total Inflow</div><div class="val">${formatCurrency(inflowPaise)}</div></div>
    <div class="card"><div class="label">Total Outflow</div><div class="val">${formatCurrency(outflowPaise)}</div></div>
    <div class="card"><div class="label">Savings Rate</div><div class="val">${savingsRatePercent}%</div></div>
  </div>
  <h3>Top Spending Categories</h3>
  <table><thead><tr><th>Category</th><th>Share</th><th style="text-align:right">Spent</th></tr></thead><tbody>${catRows || '<tr><td colspan="3">No expenses logged</td></tr>'}</tbody></table>
  <h3>Insights</h3>
  <ul>${insightItems}</ul>
  <p class="foot">Generated offline on device by Budgeto. Informational summary only.</p>
</body>
</html>`;
}

