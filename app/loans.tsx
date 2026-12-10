import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { Check, CreditCard, Plus, Sparkles, X } from 'lucide-react-native';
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
import { AddLoanSheet, PayEmiSheet } from '@/features/loans';
import {
  calculateDebtToIncome,
  comparePayoffStrategies,
  getClampedDayInMonth,
  getCreditCardSummary,
  getLoanDueStatus,
  getLoanPayoffSummary,
  isCreditCardLoan,
  isLoanMonthSkipped,
  LoanStatusKind,
  simulateLoanPrepayment,
} from '@/lib/calculations';
import {
  formatCurrency,
  formatDisplayDate,
  toISODateString,
  toMonthKey,
} from '@/lib/formatters';
import { LoanPaymentUndoPayload, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Loan, LoanType } from '@/types';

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
  const markLoanNotPaid = useFinanceStore((s) => s.markLoanNotPaid);
  const undoLoanPayment = useFinanceStore((s) => s.undoLoanPayment);

  const [tab, setTab] = useState<LoansTab>('loans');
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addDefaultType, setAddDefaultType] = useState<LoanType>('home');
  const [repayCardLoan, setRepayCardLoan] = useState<Loan | null>(null);
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<number | null>(
    () => new Date().getDate()
  );
  const [extraMonthlyRupees, setExtraMonthlyRupees] = useState(2000);
  const [selectedPrepayLoanId, setSelectedPrepayLoanId] = useState<
    string | null
  >(null);

  const [undoPayload, setUndoPayload] = useState<LoanPaymentUndoPayload | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  const now = useMemo(() => new Date(), []);
  const currentMonthKey = toMonthKey(toISODateString(now));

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

  // Calendar grid for current month (shows all loans/cards including settled ones)
  const calendarDays = useMemo(() => {
    const year = now.getFullYear();
    const month0 = now.getMonth();
    const totalDays = new Date(year, month0 + 1, 0).getDate();
    const dueByDay = new Map<number, typeof loans>();

    for (const loan of loans) {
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
      const dueLoans = dueByDay.get(day) ?? [];
      const allPaid =
        dueLoans.length > 0 &&
        dueLoans.every(
          (l) => l.lastPaidMonth === currentMonthKey || l.outstandingPaise <= 0
        );
      return {
        day,
        isToday: day === now.getDate(),
        dueLoans,
        allPaid,
      };
    });
  }, [loans, now, currentMonthKey]);

  const handleQuickMarkPaid = async (loanId: string, loanName: string) => {
    const undo = await markLoanEmiPaid({ loanId });
    if (undo) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setUndoPayload(undo);
      setToast(`Marked ${loanName} Paid`);
    }
  };

  const handleMarkNotPaid = async (loanId: string, loanName: string) => {
    await markLoanNotPaid({ loanId, monthKey: currentMonthKey });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    setUndoPayload(null);
    setToast(`Marked ${loanName} Not Paid`);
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
          title: 'Loans & Credit Cards',
          headerRight: () => (
            <Pressable
              onPress={() => {
                setAddDefaultType('home');
                setAddSheetOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Add loan or credit card"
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
            { label: 'Loans & Cards', value: 'loans' },
            { label: 'Calendar', value: 'calendar' },
            { label: 'Payoff Planner', value: 'planner' },
          ]}
        />

        {tab === 'loans' ? (
          loans.length > 0 ? (
            <View style={{ gap: spacing.md }}>
              {loans.map((loan) => {
                const isCard = isCreditCardLoan(loan);
                const cardSummary = isCard ? getCreditCardSummary(loan) : null;
                const due = getLoanDueStatus(loan, now);
                const isSkipped = isLoanMonthSkipped(loan, currentMonthKey);
                const isPaidThisMonth =
                  due.status === 'paid' || loan.outstandingPaise <= 0;
                const payoff = getLoanPayoffSummary(loan, now);
                const paidRatio = isCard && cardSummary
                  ? cardSummary.limitPaise > 0
                    ? Math.min(1, cardSummary.utilizationPercent / 100)
                    : Math.min(1, cardSummary.repaidPercent / 100)
                  : loan.tenureMonths > 0
                    ? Math.min(1, loan.emisPaid / loan.tenureMonths)
                    : 0;
                const statusColor = isSkipped
                  ? colors.danger
                  : due.status === 'overdue'
                    ? colors.danger
                    : due.status === 'due_today'
                    ? colors.warning
                    : due.status === 'paid'
                    ? colors.success
                    : colors.emis;
                const statusBg = isSkipped
                  ? colors.dangerSoft
                  : due.status === 'overdue'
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
                            {isCard && cardSummary
                              ? cardSummary.limitPaise > 0
                                ? `${cardSummary.utilizationPercent}%`
                                : `${cardSummary.repaidPercent}%`
                              : `${loan.emisPaid}/${loan.tenureMonths}`}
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
                              {isSkipped
                                ? 'Not Paid'
                                : due.status === 'overdue'
                                  ? `Overdue ${due.daysOverdue}d`
                                  : isCard && loan.outstandingPaise <= 0
                                    ? 'Cleared'
                                    : STATUS_LABEL[due.status]}
                            </Text>
                          </View>
                        </View>
                        {isCard && cardSummary ? (
                          <>
                            <Text
                              style={[
                                typography.caption,
                                { color: colors.muted, marginTop: 2 },
                              ]}
                            >
                              Credit Card • {loan.lender}
                              {cardSummary.limitPaise > 0
                                ? ` • Limit ${formatCurrency(cardSummary.limitPaise)}`
                                : ''}
                            </Text>
                            <View style={{ marginTop: spacing.sm, gap: 8 }}>
                              <View>
                                <Text
                                  style={[
                                    typography.caption,
                                    { color: colors.muted },
                                  ]}
                                >
                                  Due: {formatCurrency(cardSummary.usedPaise)}
                                  {cardSummary.limitPaise > 0
                                    ? ` • Avail ${formatCurrency(cardSummary.availablePaise)}`
                                    : ''}
                                </Text>
                                <Text
                                  style={[
                                    typography.caption,
                                    { color: colors.muted },
                                  ]}
                                >
                                  Repaid: {formatCurrency(cardSummary.totalRepaidPaise)}
                                  {cardSummary.lastPaidDate
                                    ? ` • Last ${formatDisplayDate(cardSummary.lastPaidDate)}`
                                    : ` • Due Day ${loan.dueDay}`}
                                </Text>
                              </View>
                              <View style={styles.loanToggleRow}>
                                <Pressable
                                  onPress={() =>
                                    loan.outstandingPaise > 0
                                      ? setRepayCardLoan(loan)
                                      : router.push({
                                          pathname: '/loan/[id]',
                                          params: { id: loan.id },
                                        })
                                  }
                                  accessibilityRole="button"
                                  accessibilityLabel={`Mark ${loan.name} paid`}
                                  style={[
                                    styles.loanTogglePill,
                                    {
                                      backgroundColor: isPaidThisMonth
                                        ? colors.successSoft
                                        : colors.surfaceElevated,
                                      borderColor: isPaidThisMonth
                                        ? colors.success
                                        : colors.border,
                                    },
                                  ]}
                                >
                                  <Check
                                    size={13}
                                    color={
                                      isPaidThisMonth ? colors.success : colors.muted
                                    }
                                  />
                                  <Text
                                    style={[
                                      styles.loanToggleText,
                                      {
                                        color: isPaidThisMonth
                                          ? colors.success
                                          : colors.text,
                                      },
                                    ]}
                                  >
                                    {loan.outstandingPaise > 0 ? 'Repay / Paid' : 'Paid'}
                                  </Text>
                                </Pressable>

                                <Pressable
                                  onPress={() =>
                                    void handleMarkNotPaid(loan.id, loan.name)
                                  }
                                  accessibilityRole="button"
                                  accessibilityLabel={`Mark ${loan.name} not paid`}
                                  style={[
                                    styles.loanTogglePill,
                                    {
                                      backgroundColor: isSkipped
                                        ? colors.dangerSoft
                                        : colors.surfaceElevated,
                                      borderColor: isSkipped
                                        ? colors.danger
                                        : colors.border,
                                    },
                                  ]}
                                >
                                  <X
                                    size={13}
                                    color={
                                      isSkipped ? colors.danger : colors.muted
                                    }
                                  />
                                  <Text
                                    style={[
                                      styles.loanToggleText,
                                      {
                                        color: isSkipped
                                          ? colors.danger
                                          : colors.text,
                                      },
                                    ]}
                                  >
                                    Not Paid
                                  </Text>
                                </Pressable>
                              </View>
                            </View>
                          </>
                        ) : (
                          <>
                            <Text
                              style={[
                                typography.caption,
                                { color: colors.muted, marginTop: 2 },
                              ]}
                            >
                              {loan.lender} • {loan.annualInterestRate}% p.a. • Ends{' '}
                              {formatDisplayDate(payoff.endDateIso)}
                            </Text>
                            <View style={{ marginTop: spacing.sm, gap: 8 }}>
                              <View>
                                <Text
                                  style={[
                                    typography.caption,
                                    { color: colors.muted },
                                  ]}
                                >
                                  EMI {formatCurrency(loan.emiPaise)} •{' '}
                                  {isSkipped
                                    ? 'Marked Not Paid this month'
                                    : due.status === 'paid'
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
                              <View style={styles.loanToggleRow}>
                                <Pressable
                                  onPress={() => {
                                    if (!isPaidThisMonth && loan.outstandingPaise > 0) {
                                      void handleQuickMarkPaid(loan.id, loan.name);
                                    }
                                  }}
                                  accessibilityRole="button"
                                  accessibilityLabel={`Mark ${loan.name} paid`}
                                  style={[
                                    styles.loanTogglePill,
                                    {
                                      backgroundColor: isPaidThisMonth
                                        ? colors.successSoft
                                        : colors.surfaceElevated,
                                      borderColor: isPaidThisMonth
                                        ? colors.success
                                        : colors.border,
                                    },
                                  ]}
                                >
                                  <Check
                                    size={13}
                                    color={
                                      isPaidThisMonth ? colors.success : colors.muted
                                    }
                                  />
                                  <Text
                                    style={[
                                      styles.loanToggleText,
                                      {
                                        color: isPaidThisMonth
                                          ? colors.success
                                          : colors.text,
                                      },
                                    ]}
                                  >
                                    Paid
                                  </Text>
                                </Pressable>

                                <Pressable
                                  onPress={() =>
                                    void handleMarkNotPaid(loan.id, loan.name)
                                  }
                                  accessibilityRole="button"
                                  accessibilityLabel={`Mark ${loan.name} not paid`}
                                  style={[
                                    styles.loanTogglePill,
                                    {
                                      backgroundColor: isSkipped
                                        ? colors.dangerSoft
                                        : colors.surfaceElevated,
                                      borderColor: isSkipped
                                        ? colors.danger
                                        : colors.border,
                                    },
                                  ]}
                                >
                                  <X
                                    size={13}
                                    color={
                                      isSkipped ? colors.danger : colors.muted
                                    }
                                  />
                                  <Text
                                    style={[
                                      styles.loanToggleText,
                                      {
                                        color: isSkipped
                                          ? colors.danger
                                          : colors.text,
                                      },
                                    ]}
                                  >
                                    Not Paid
                                  </Text>
                                </Pressable>
                              </View>
                            </View>
                          </>
                        )}
                      </View>
                    </View>
                  </Card>
                );
              })}

              <View style={styles.addActionRow}>
                <Button
                  label="Add Credit Card"
                  variant="secondary"
                  leftIcon={<CreditCard size={16} color={colors.emis} />}
                  onPress={() => {
                    setAddDefaultType('credit_card');
                    setAddSheetOpen(true);
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  label="Add Loan / EMI"
                  variant="secondary"
                  leftIcon={<Plus size={16} color={colors.primary} />}
                  onPress={() => {
                    setAddDefaultType('home');
                    setAddSheetOpen(true);
                  }}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : (
            <Card>
              <EmptyState
                title="No loans or credit cards"
                description="Track loans, 0% EMIs, and credit card repayments with due-date reminders."
                actionLabel="Add Credit Card"
                onAction={() => {
                  setAddDefaultType('credit_card');
                  setAddSheetOpen(true);
                }}
              />
              <View style={{ marginTop: spacing.sm }}>
                <Button
                  label="Add Loan / EMI"
                  variant="ghost"
                  fullWidth
                  onPress={() => {
                    setAddDefaultType('home');
                    setAddSheetOpen(true);
                  }}
                />
              </View>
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
              Due Dates (Paid / Not Paid)
            </Text>
            <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
              Tap any day to see or mark EMIs and Credit Cards Paid or Not Paid
            </Text>
            <View style={[styles.calendarGrid, { marginTop: spacing.md }]}>
              {calendarDays.map((cell) => {
                const hasDue = cell.dueLoans.length > 0;
                const isSelected = selectedCalendarDay === cell.day;
                const cellBg = hasDue
                  ? cell.allPaid
                    ? colors.successSoft
                    : colors.dangerSoft
                  : cell.isToday
                    ? colors.primarySoft
                    : colors.surfaceElevated;
                const cellTextColor = hasDue
                  ? cell.allPaid
                    ? colors.success
                    : colors.danger
                  : colors.text;
                return (
                  <Pressable
                    key={cell.day}
                    onPress={() => setSelectedCalendarDay(cell.day)}
                    accessibilityRole="button"
                    accessibilityLabel={`Day ${cell.day}`}
                    style={[
                      styles.dayCell,
                      {
                        borderRadius: radii.sm,
                        backgroundColor: cellBg,
                        borderWidth: isSelected ? 1.5 : cell.isToday ? 1 : 0,
                        borderColor: isSelected
                          ? colors.text
                          : colors.primary,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.caption,
                        tabularNums,
                        { color: cellTextColor },
                      ]}
                    >
                      {cell.day}
                    </Text>
                    {hasDue ? (
                      <View
                        style={[
                          styles.dueDot,
                          {
                            backgroundColor: cell.allPaid
                              ? colors.success
                              : colors.danger,
                          },
                        ]}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            {selectedCalendarDay !== null ? (
              <View
                style={{
                  marginTop: spacing.md,
                  paddingTop: spacing.md,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                  gap: spacing.sm,
                }}
              >
                <Text style={[typography.bodySemibold, { color: colors.text }]}>
                  Day {selectedCalendarDay}{' '}
                  {now.toLocaleDateString('en-IN', { month: 'long' })} Schedule
                </Text>
                {(
                  calendarDays.find((c) => c.day === selectedCalendarDay)
                    ?.dueLoans ?? []
                ).length > 0 ? (
                  (
                    calendarDays.find((c) => c.day === selectedCalendarDay)
                      ?.dueLoans ?? []
                  ).map((dl) => {
                    const paid =
                      dl.lastPaidMonth === currentMonthKey ||
                      dl.outstandingPaise <= 0;
                    return (
                      <View
                        key={dl.id}
                        style={[
                          styles.calendarDueItem,
                          {
                            backgroundColor: colors.surfaceElevated,
                            borderRadius: radii.chip,
                          },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              typography.bodySemibold,
                              { color: colors.text },
                            ]}
                          >
                            {dl.name}
                          </Text>
                          <Text
                            style={[typography.caption, { color: colors.muted }]}
                          >
                            {paid ? 'Paid' : 'Not Paid'} •{' '}
                            {formatCurrency(
                              isCreditCardLoan(dl)
                                ? dl.outstandingPaise || dl.emiPaise
                                : dl.emiPaise
                            )}
                          </Text>
                        </View>
                        <View style={styles.loanToggleRow}>
                          <Pressable
                            onPress={() =>
                              isCreditCardLoan(dl)
                                ? setRepayCardLoan(dl)
                                : void handleQuickMarkPaid(dl.id, dl.name)
                            }
                            style={[
                              styles.loanTogglePill,
                              {
                                backgroundColor: paid
                                  ? colors.successSoft
                                  : colors.card,
                                borderColor: paid
                                  ? colors.success
                                  : colors.border,
                              },
                            ]}
                          >
                            <Check
                              size={12}
                              color={paid ? colors.success : colors.muted}
                            />
                            <Text
                              style={[
                                styles.loanToggleText,
                                { color: paid ? colors.success : colors.text },
                              ]}
                            >
                              Paid
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => void handleMarkNotPaid(dl.id, dl.name)}
                            style={[
                              styles.loanTogglePill,
                              {
                                backgroundColor: !paid
                                  ? colors.dangerSoft
                                  : colors.card,
                                borderColor: !paid
                                  ? colors.danger
                                  : colors.border,
                              },
                            ]}
                          >
                            <X
                              size={12}
                              color={!paid ? colors.danger : colors.muted}
                            />
                            <Text
                              style={[
                                styles.loanToggleText,
                                { color: !paid ? colors.danger : colors.text },
                              ]}
                            >
                              Not Paid
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })
                ) : (
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    No loan or credit card due on Day {selectedCalendarDay}.
                  </Text>
                )}
              </View>
            ) : null}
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
        defaultType={addDefaultType}
        onSaved={(name) => setToast(`Saved: ${name}`)}
      />

      <PayEmiSheet
        visible={repayCardLoan !== null}
        onClose={() => setRepayCardLoan(null)}
        loan={repayCardLoan}
        onPaid={(msg, undo) => {
          setUndoPayload(undo);
          setToast(msg);
        }}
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
  addActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  loanToggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  loanTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  loanToggleText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  calendarDueItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    gap: 8,
  },
});

