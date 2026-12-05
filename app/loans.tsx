import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { Plus, Sparkles } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  AmountText,
  Button,
  Card,
  Chip,
  EmptyState,
  ProgressRing,
  SegmentedControl,
  Slider,
  Snackbar,
} from '@/components';
import { AddLoanSheet } from '@/features/loans';
import {
  calculateDebtToIncome,
  comparePayoffStrategies,
  getClampedDayInMonth,
  getLoanDueStatus,
  getLoanPayoffSummary,
  LoanStatusKind,
  simulateLoanPrepayment,
} from '@/lib/calculations';
import { formatCurrency, formatDisplayDate } from '@/lib/formatters';
import { LoanPaymentUndoPayload, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

type LoansTab = 'loans' | 'calendar' | 'planner';

const STATUS_LABEL: Record<LoanStatusKind, string> = {
  upcoming: 'Upcoming',
  due_today: 'Due today',
  overdue: 'Overdue',
  paid: 'Paid',
};

export default function LoansScreen() {
  const router = useRouter();
  const { colors, typography, tabularNums, spacing, radii, minTouchTarget } =
    useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const incomes = useFinanceStore((s) => s.incomes);
  const loans = useFinanceStore((s) => s.loans);
  const markLoanEmiPaid = useFinanceStore((s) => s.markLoanEmiPaid);
  const undoLoanPayment = useFinanceStore((s) => s.undoLoanPayment);

  const [tab, setTab] = useState<LoansTab>('loans');
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [extraMonthlyRupees, setExtraMonthlyRupees] = useState(2000);
  const [selectedPrepayLoanId, setSelectedPrepayLoanId] = useState<
    string | null
  >(null);

  const [undoPayload, setUndoPayload] = useState<LoanPaymentUndoPayload | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  const now = useMemo(() => new Date(), []);

  const stableIncomePaise = useMemo(() => {
    const stableMonth = incomes
      .filter((i) => i.isStable ?? i.source === 'salary')
      .reduce((sum, i) => sum + i.amountPaise, 0);
    return stableMonth > 0 ? stableMonth : settings.defaultMonthlyIncomePaise;
  }, [incomes, settings.defaultMonthlyIncomePaise]);

  const activeLoans = useMemo(
    () => loans.filter((l) => l.outstandingPaise > 0),
    [loans]
  );

  const dashboard = useMemo(() => {
    const totalMonthlyEmiPaise = activeLoans.reduce(
      (sum, l) => sum + l.emiPaise,
      0
    );
    const totalOutstandingPaise = activeLoans.reduce(
      (sum, l) => sum + l.outstandingPaise,
      0
    );
    const summaries = activeLoans.map((l) => getLoanPayoffSummary(l, now));
    const totalInterestRemainingPaise = summaries.reduce(
      (sum, s) => sum + s.totalInterestRemainingPaise,
      0
    );
    const dti = calculateDebtToIncome(totalMonthlyEmiPaise, stableIncomePaise);
    const payoff = comparePayoffStrategies(
      activeLoans,
      extraMonthlyRupees * 100,
      now
    );

    return {
      totalMonthlyEmiPaise,
      totalOutstandingPaise,
      totalInterestRemainingPaise,
      dti,
      payoff,
    };
  }, [activeLoans, stableIncomePaise, extraMonthlyRupees, now]);

  const selectedPrepayLoan = useMemo(() => {
    if (selectedPrepayLoanId) {
      const found = activeLoans.find((l) => l.id === selectedPrepayLoanId);
      if (found) return found;
    }
    return activeLoans[0] ?? null;
  }, [activeLoans, selectedPrepayLoanId]);

  const prepaySim = useMemo(() => {
    if (!selectedPrepayLoan) return null;
    return simulateLoanPrepayment(
      selectedPrepayLoan,
      extraMonthlyRupees * 100,
      now
    );
  }, [selectedPrepayLoan, extraMonthlyRupees, now]);

  // Calendar grid for current month
  const calendarDays = useMemo(() => {
    const year = now.getFullYear();
    const month0 = now.getMonth();
    const totalDays = new Date(year, month0 + 1, 0).getDate();
    const dueByDay = new Map<number, typeof loans>();

    for (const loan of activeLoans) {
      if (
        loan.cadence === 'yearly' &&
        loan.dueMonth &&
        loan.dueMonth !== month0 + 1
      ) {
        continue;
      }
      const day = getClampedDayInMonth(year, month0, loan.dueDay);
      const list = dueByDay.get(day) ?? [];
      list.push(loan);
      dueByDay.set(day, list);
    }

    return Array.from({ length: totalDays }, (_, idx) => {
      const day = idx + 1;
      return {
        day,
        isToday: day === now.getDate(),
        dueLoans: dueByDay.get(day) ?? [],
      };
    });
  }, [activeLoans, now]);

  const handleQuickMarkPaid = async (loanId: string, loanName: string) => {
    const undo = await markLoanEmiPaid({ loanId });
    if (undo) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setUndoPayload(undo);
      setToast(`Marked ${loanName} EMI paid`);
    }
  };

  const dtiColor =
    dashboard.dti.tone === 'red'
      ? colors.danger
      : dashboard.dti.tone === 'amber'
      ? colors.warning
      : colors.success;
  const dtiBg =
    dashboard.dti.tone === 'red'
      ? colors.dangerSoft
      : dashboard.dti.tone === 'amber'
      ? colors.warningSoft
      : colors.successSoft;

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Loans & EMIs',
          headerRight: () => (
            <Pressable
              onPress={() => setAddSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Add loan"
              style={{
                minWidth: minTouchTarget,
                minHeight: minTouchTarget,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Plus size={22} color={colors.primary} />
            </Pressable>
          ),
        }}
      />

      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{
          padding: spacing.xl,
          gap: spacing.lg,
          paddingBottom: 100,
        }}
      >
        {/* Summary Dashboard Card */}
        <Card>
          <View style={styles.summaryTop}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                TOTAL MONTHLY EMI
              </Text>
              <AmountText
                amountPaise={dashboard.totalMonthlyEmiPaise}
                variant="display"
                color={colors.text}
                style={{ marginTop: 2 }}
              />
            </View>
            <View
              style={[
                styles.dtiPill,
                {
                  backgroundColor: dtiBg,
                  borderRadius: radii.pill,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs + 2,
                },
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  tabularNums,
                  { color: dtiColor },
                ]}
              >
                DTI {dashboard.dti.percent}%
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.statsRow,
              {
                marginTop: spacing.lg,
                paddingTop: spacing.md,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Outstanding
              </Text>
              <AmountText
                amountPaise={dashboard.totalOutstandingPaise}
                variant="bodySemibold"
                compact
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Interest left
              </Text>
              <AmountText
                amountPaise={dashboard.totalInterestRemainingPaise}
                variant="bodySemibold"
                compact
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Debt-free
              </Text>
              <Text style={[typography.bodySemibold, { color: colors.text }]}>
                {activeLoans.length > 0
                  ? formatDisplayDate(dashboard.payoff.baseline.debtFreeDate)
                  : 'Today'}
              </Text>
            </View>
          </View>
        </Card>

        <SegmentedControl<LoansTab>
          value={tab}
          onChange={setTab}
          options={[
            { label: 'Loans', value: 'loans' },
            { label: 'Calendar', value: 'calendar' },
            { label: 'Payoff Planner', value: 'planner' },
          ]}
        />

        {tab === 'loans' ? (
          loans.length > 0 ? (
            <View style={{ gap: spacing.md }}>
              {loans.map((loan) => {
                const due = getLoanDueStatus(loan, now);
                const payoff = getLoanPayoffSummary(loan, now);
                const paidRatio =
                  loan.tenureMonths > 0
                    ? Math.min(1, loan.emisPaid / loan.tenureMonths)
                    : 0;
                const statusColor =
                  due.status === 'overdue'
                    ? colors.danger
                    : due.status === 'due_today'
                    ? colors.warning
                    : due.status === 'paid'
                    ? colors.success
                    : colors.emis;
                const statusBg =
                  due.status === 'overdue'
                    ? colors.dangerSoft
                    : due.status === 'due_today'
                    ? colors.warningSoft
                    : due.status === 'paid'
                    ? colors.successSoft
                    : colors.emisSoft;

                return (
                  <Card
                    key={loan.id}
                    onPress={() =>
                      router.push({ pathname: '/loan/[id]', params: { id: loan.id } })
                    }
                  >
                    <View style={styles.loanRow}>
                      <ProgressRing
                        progress={paidRatio}
                        size={54}
                        strokeWidth={5}
                        color={statusColor}
                        centerContent={
                          <Text
                            style={[
                              typography.caption,
                              tabularNums,
                              { color: colors.text, fontSize: 11 },
                            ]}
                          >
                            {loan.emisPaid}/{loan.tenureMonths}
                          </Text>
                        }
                      />
                      <View style={{ flex: 1, marginLeft: spacing.md }}>
                        <View style={styles.loanTitleRow}>
                          <Text
                            style={[
                              typography.heading,
                              { color: colors.text, flex: 1 },
                            ]}
                            numberOfLines={1}
                          >
                            {loan.name}
                          </Text>
                          <View
                            style={{
                              backgroundColor: statusBg,
                              borderRadius: radii.pill,
                              paddingHorizontal: 10,
                              paddingVertical: 4,
                            }}
                          >
                            <Text
                              style={[
                                typography.caption,
                                { color: statusColor },
                              ]}
                            >
                              {due.status === 'overdue'
                                ? `Overdue ${due.daysOverdue}d`
                                : STATUS_LABEL[due.status]}
                            </Text>
                          </View>
                        </View>
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.muted, marginTop: 2 },
                          ]}
                        >
                          {loan.lender} • {loan.annualInterestRate}% p.a. • Ends{' '}
                          {formatDisplayDate(payoff.endDateIso)}
                        </Text>
                        <View
                          style={[styles.loanBottomRow, { marginTop: spacing.sm }]}
                        >
                          <View>
                            <Text
                              style={[
                                typography.caption,
                                { color: colors.muted },
                              ]}
                            >
                              EMI {formatCurrency(loan.emiPaise)} •{' '}
                              {due.status === 'paid'
                                ? `Next ${formatDisplayDate(due.dueDateIso)}`
                                : due.status === 'due_today'
                                ? 'Due today'
                                : due.status === 'overdue'
                                ? `Was due ${formatDisplayDate(due.dueDateIso)}`
                                : `In ${due.daysLeft}d`}
                            </Text>
                            <Text
                              style={[
                                typography.caption,
                                { color: colors.muted },
                              ]}
                            >
                              Outstanding: {formatCurrency(loan.outstandingPaise)}
                            </Text>
                          </View>
                          {due.status !== 'paid' && loan.outstandingPaise > 0 ? (
                            <Button
                              label="Mark paid"
                              variant="secondary"
                              onPress={() =>
                                void handleQuickMarkPaid(loan.id, loan.name)
                              }
                            />
                          ) : null}
                        </View>
                      </View>
                    </View>
                  </Card>
                );
              })}

              <Button
                label="Add Another Loan / EMI"
                variant="secondary"
                leftIcon={<Plus size={16} color={colors.primary} />}
                fullWidth
                onPress={() => setAddSheetOpen(true)}
              />
            </View>
          ) : (
            <Card>
              <EmptyState
                title="No loans added"
                description="Track home, vehicle, personal, education, or 0% EMIs with smart reminders."
                actionLabel="Add loan"
                onAction={() => setAddSheetOpen(true)}
              />
            </Card>
          )
        ) : null}

        {tab === 'calendar' ? (
          <Card>
            <Text style={[typography.heading, { color: colors.text }]}>
              {now.toLocaleDateString('en-IN', {
                month: 'long',
                year: 'numeric',
              })}{' '}
              EMI Due Dates
            </Text>
            <View style={[styles.calendarGrid, { marginTop: spacing.md }]}>
              {calendarDays.map((cell) => {
                const hasDue = cell.dueLoans.length > 0;
                return (
                  <View
                    key={cell.day}
                    style={[
                      styles.dayCell,
                      {
                        borderRadius: radii.sm,
                        backgroundColor: hasDue
                          ? colors.emisSoft
                          : cell.isToday
                          ? colors.primarySoft
                          : colors.surfaceElevated,
                        borderWidth: cell.isToday ? 1.5 : 0,
                        borderColor: colors.primary,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.caption,
                        tabularNums,
                        {
                          color: hasDue ? colors.emis : colors.text,
                        },
                      ]}
                    >
                      {cell.day}
                    </Text>
                    {hasDue ? (
                      <View
                        style={[
                          styles.dueDot,
                          { backgroundColor: colors.emis },
                        ]}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </Card>
        ) : null}

        {tab === 'planner' ? (
          activeLoans.length > 0 ? (
            <View style={{ gap: spacing.lg }}>
              <Card>
                <Text style={[typography.heading, { color: colors.text }]}>
                  Avalanche vs Snowball
                </Text>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.muted, marginTop: 2, marginBottom: spacing.md },
                  ]}
                >
                  Educational comparison only — see how extra monthly payments
                  accelerate your debt-free date
                </Text>

                <Slider
                  label="Extra monthly payment"
                  value={extraMonthlyRupees}
                  min={0}
                  max={25000}
                  step={500}
                  valueDisplay={formatCurrency(extraMonthlyRupees * 100)}
                  onChange={setExtraMonthlyRupees}
                />

                <View style={styles.compareRow}>
                  <Card
                    style={{
                      flex: 1,
                      backgroundColor: colors.surfaceElevated,
                      borderWidth:
                        dashboard.payoff.recommendedStrategy === 'avalanche'
                          ? 1.5
                          : 0,
                      borderColor: colors.primary,
                    }}
                  >
                    <Text
                      style={[typography.bodySemibold, { color: colors.primary }]}
                    >
                      Avalanche
                    </Text>
                    <Text style={[typography.caption, { color: colors.muted }]}>
                      Highest interest first
                    </Text>
                    <AmountText
                      amountPaise={dashboard.payoff.avalanche.interestSavedPaise}
                      variant="heading"
                      color={colors.success}
                      style={{ marginTop: spacing.sm }}
                    />
                    <Text style={[typography.caption, { color: colors.muted }]}>
                      interest saved • {dashboard.payoff.avalanche.monthsSaved}m
                      faster
                    </Text>
                  </Card>

                  <Card
                    style={{
                      flex: 1,
                      backgroundColor: colors.surfaceElevated,
                      borderWidth:
                        dashboard.payoff.recommendedStrategy === 'snowball'
                          ? 1.5
                          : 0,
                      borderColor: colors.primary,
                    }}
                  >
                    <Text
                      style={[typography.bodySemibold, { color: colors.text }]}
                    >
                      Snowball
                    </Text>
                    <Text style={[typography.caption, { color: colors.muted }]}>
                      Smallest balance first
                    </Text>
                    <AmountText
                      amountPaise={dashboard.payoff.snowball.interestSavedPaise}
                      variant="heading"
                      color={colors.success}
                      style={{ marginTop: spacing.sm }}
                    />
                    <Text style={[typography.caption, { color: colors.muted }]}>
                      interest saved • {dashboard.payoff.snowball.monthsSaved}m
                      faster
                    </Text>
                  </Card>
                </View>

                <View
                  style={[
                    styles.tipBox,
                    {
                      backgroundColor: colors.primarySoft,
                      borderRadius: radii.chip,
                      padding: spacing.md,
                      marginTop: spacing.md,
                    },
                  ]}
                >
                  <Sparkles size={16} color={colors.primary} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.text, marginLeft: 8, flex: 1 },
                    ]}
                  >
                    {dashboard.payoff.recommendationReason}
                  </Text>
                </View>
              </Card>

              {/* Single-loan Prepayment Simulator */}
              {selectedPrepayLoan && prepaySim ? (
                <Card>
                  <Text style={[typography.heading, { color: colors.text }]}>
                    Prepayment Simulator
                  </Text>
                  <View style={[styles.chipRow, { marginTop: spacing.sm }]}>
                    {activeLoans.map((l) => (
                      <Chip
                        key={l.id}
                        label={l.name}
                        selected={selectedPrepayLoan.id === l.id}
                        onPress={() => setSelectedPrepayLoanId(l.id)}
                      />
                    ))}
                  </View>
                  <Text
                    style={[
                      typography.body,
                      { color: colors.text, marginTop: spacing.md },
                    ]}
                  >
                    If I pay an extra{' '}
                    <Text style={{ fontWeight: '700', color: colors.primary }}>
                      {formatCurrency(extraMonthlyRupees * 100)}/month
                    </Text>{' '}
                    on {selectedPrepayLoan.name}, I finish{' '}
                    <Text style={{ fontWeight: '700', color: colors.success }}>
                      {prepaySim.monthsSaved} month
                      {prepaySim.monthsSaved === 1 ? '' : 's'} earlier
                    </Text>{' '}
                    and save{' '}
                    <Text style={{ fontWeight: '700', color: colors.success }}>
                      {formatCurrency(prepaySim.interestSavedPaise)}
                    </Text>{' '}
                    in interest.
                  </Text>
                </Card>
              ) : null}
            </View>
          ) : (
            <Card>
              <EmptyState
                title="No active loans to simulate"
                description="Add a loan to compare Avalanche vs Snowball strategies."
              />
            </Card>
          )
        ) : null}
      </ScrollView>

      <AddLoanSheet
        visible={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        onSaved={(name) => setToast(`Saved loan: ${name}`)}
      />

      <Snackbar
        visible={toast !== null}
        message={toast ?? ''}
        durationMs={10000}
        actionLabel={undoPayload ? 'Undo' : undefined}
        onAction={
          undoPayload
            ? () => {
                void undoLoanPayment(undoPayload);
                setUndoPayload(null);
              }
            : undefined
        }
        onDismiss={() => {
          setToast(null);
          setUndoPayload(null);
        }}
        tone="success"
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dtiPill: {},
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  loanRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  loanTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loanBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dayCell: {
    width: '13%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dueDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 2,
  },
  compareRow: {
    flexDirection: 'row',
    gap: 10,
  },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});

