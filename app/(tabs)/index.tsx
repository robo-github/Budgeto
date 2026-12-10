import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Href, useRouter } from 'expo-router';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bike,
  CandlestickChart,
  Check,
  CheckCircle2,
  CreditCard,
  PiggyBank,
  Plus,
  Settings as SettingsIcon,
  TrendingUp,
  X,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AmountText,
  BucketCard,
  Button,
  Card,
  EmptyState,
  GlassSurface,
  GoalCard,
  LuxuryCanvas,
  Snackbar,
  TransactionRow,
} from '@/components';
import { MoveMoneySheet } from '@/features/buckets';
import { QuickAddExpenseSheet } from '@/features/expenses';
import { AddGigSheet, AddIncomeSheet } from '@/features/income';
import { PayEmiSheet, PickLoanToPaySheet } from '@/features/loans';
import { AddTradeSheet } from '@/features/trading';
import {
  BucketSummary,
  computeMonthBucketSummaries,
  filterVisibleBucketSummaries,
  getEmiFundingStatus,
  getGoalTrackStatus,
  getHoldingPeriodStatus,
  getLoanDueStatus,
  getVisibleQuickActions,
} from '@/lib/calculations';
import {
  formatCurrency,
  formatDisplayDate,
  toISODateString,
  toMonthKey,
} from '@/lib/formatters';
import { LoanPaymentUndoPayload, useAuthStore, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Loan } from '@/types';

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeScreen() {
  const router = useRouter();
  const { colors, typography, spacing, radii, shadows, minTouchTarget, isDark } =
    useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const authUser = useAuthStore((s) => s.user);
  const buckets = useFinanceStore((s) => s.buckets);
  const categories = useFinanceStore((s) => s.categories);
  const incomeStreams = useFinanceStore((s) => s.incomeStreams);
  const incomes = useFinanceStore((s) => s.incomes);
  const expenses = useFinanceStore((s) => s.expenses);
  const bucketTransfers = useFinanceStore((s) => s.bucketTransfers);
  const goals = useFinanceStore((s) => s.goals);
  const loans = useFinanceStore((s) => s.loans);
  const holdings = useFinanceStore((s) => s.holdings);
  const confirmSalaryStream = useFinanceStore((s) => s.confirmSalaryStream);
  const markLoanEmiPaid = useFinanceStore((s) => s.markLoanEmiPaid);
  const undoLoanPayment = useFinanceStore((s) => s.undoLoanPayment);
  const setHoldingPaymentStatus = useFinanceStore(
    (s) => s.setHoldingPaymentStatus
  );
  const lastAutoPostedCount = useFinanceStore((s) => s.lastAutoPostedCount);
  const clearAutoPostedNotice = useFinanceStore(
    (s) => s.clearAutoPostedNotice
  );

  const [fabOpen, setFabOpen] = useState(false);
  const [incomeSheetOpen, setIncomeSheetOpen] = useState(false);
  const [gigSheetOpen, setGigSheetOpen] = useState(false);
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [tradeSheetOpen, setTradeSheetOpen] = useState(false);
  const [pickLoanSheetOpen, setPickLoanSheetOpen] = useState(false);
  const [payingLoan, setPayingLoan] = useState<Loan | null>(null);
  const [loanUndoPayload, setLoanUndoPayload] =
    useState<LoanPaymentUndoPayload | null>(null);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toISODateString(now), [now]);
  const currentMonthKey = useMemo(() => toMonthKey(todayIso), [todayIso]);
  const greeting = getGreeting(now.getHours());

  const bucketSummaries = useMemo(
    () =>
      computeMonthBucketSummaries({
        buckets,
        incomes,
        expenses,
        transfers: bucketTransfers,
        monthKey: currentMonthKey,
      }),
    [buckets, incomes, expenses, bucketTransfers, currentMonthKey]
  );

  const visibleBuckets = useMemo(
    () =>
      filterVisibleBucketSummaries({
        summaries: bucketSummaries,
        loans,
        settings,
      }),
    [bucketSummaries, loans, settings]
  );

  const visibleQuickActions = useMemo(
    () =>
      getVisibleQuickActions({
        settings,
        incomeStreams,
        loans,
      }),
    [settings, incomeStreams, loans]
  );

  const bucketPairs = useMemo(() => {
    const rows: BucketSummary[][] = [];
    for (let i = 0; i < visibleBuckets.length; i += 2) {
      rows.push(visibleBuckets.slice(i, i + 2));
    }
    return rows;
  }, [visibleBuckets]);

  const monthStats = useMemo(() => {
    const monthIncomes = incomes.filter(
      (i) => toMonthKey(i.date) === currentMonthKey
    );
    const monthExpenses = expenses.filter(
      (e) => toMonthKey(e.date) === currentMonthKey
    );

    let stableIncomePaise = 0;
    let variableIncomePaise = 0;
    for (const inc of monthIncomes) {
      const stable = inc.isStable ?? inc.source === 'salary';
      if (stable) {
        stableIncomePaise += inc.amountPaise;
      } else {
        variableIncomePaise += inc.amountPaise;
      }
    }

    const totalIncomePaise = stableIncomePaise + variableIncomePaise;
    const totalSpentPaise = monthExpenses.reduce(
      (sum, e) => sum + e.amountPaise,
      0
    );

    const activeLoans = loans.filter((l) => l.outstandingPaise > 0);
    const totalEmiDuePaise = activeLoans.reduce((sum, l) => sum + l.emiPaise, 0);
    const emiBucket = bucketSummaries.find((b) => b.type === 'emis');
    const emiFundedPaise = emiBucket?.allocatedPaise ?? 0;

    const upcomingLoans = [...activeLoans]
      .filter((l) => l.lastPaidMonth !== currentMonthKey)
      .map((l) => {
        const dueStatus = getLoanDueStatus(l, now);
        return {
          ...l,
          dueStatus,
          sortOrder:
            dueStatus.status === 'overdue'
              ? -dueStatus.daysOverdue
              : dueStatus.daysLeft,
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .slice(0, 3);

    const nextDue = upcomingLoans[0];
    const nextDueDateLabel = nextDue
      ? nextDue.cadence === 'yearly' && nextDue.dueMonth
        ? new Date(
          now.getFullYear(),
          nextDue.dueMonth - 1,
          nextDue.dueDay
        ).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
        : `${nextDue.dueDay} ${now.toLocaleDateString('en-IN', {
          month: 'short',
        })}`
      : undefined;

    const emiStatus = getEmiFundingStatus({
      totalEmiDuePaise,
      emiFundedPaise,
      stableIncomePaise:
        stableIncomePaise > 0
          ? stableIncomePaise
          : settings.defaultMonthlyIncomePaise,
      nextDueDateLabel,
    });

    return {
      stableIncomePaise,
      variableIncomePaise,
      totalIncomePaise,
      totalSpentPaise,
      availablePaise: totalIncomePaise - totalSpentPaise,
      emiStatus,
      upcomingLoans,
    };
  }, [
    incomes,
    expenses,
    loans,
    bucketSummaries,
    currentMonthKey,
    now,
    settings.defaultMonthlyIncomePaise,
  ]);

  const pendingSalaryStream = useMemo(() => {
    const dayOfMonth = now.getDate();
    return incomeStreams.find(
      (s) =>
        s.active &&
        (s.type === 'salary' || s.type === 'rental') &&
        s.defaultAmountPaise > 0 &&
        (s.creditDayOfMonth ?? 1) <= dayOfMonth &&
        s.lastConfirmedMonth !== currentMonthKey
    );
  }, [incomeStreams, now, currentMonthKey]);

  const recentActivity = useMemo(() => {
    const categoryMap = new Map(categories.map((c) => [c.id, c]));
    const bucketMap = new Map(buckets.map((b) => [b.id, b]));

    const incomeItems = incomes.map((inc) => ({
      id: inc.id,
      sortKey: `${inc.date}-${inc.createdAt}`,
      title:
        inc.note ||
        (inc.source === 'gig'
          ? `${inc.gigDetails?.platform ?? 'Gig'} delivery`
          : `${inc.source.charAt(0).toUpperCase()}${inc.source.slice(1)}`),
      subtitle: `${inc.isStable ?? inc.source === 'salary' ? 'Stable' : 'Variable'
        } • ${formatDisplayDate(inc.date)}`,
      amountPaise: inc.amountPaise,
      type: 'income' as const,
      icon:
        inc.source === 'gig'
          ? 'bike'
          : inc.source === 'gift'
            ? 'gift'
            : 'briefcase',
      color: colors.success,
    }));

    const expenseItems = expenses.map((exp) => {
      const cat = categoryMap.get(exp.categoryId);
      const bucket = bucketMap.get(exp.bucketId);
      return {
        id: exp.id,
        sortKey: `${exp.date}-${exp.createdAt}`,
        title: exp.note || cat?.name || 'Expense',
        subtitle: `${bucket?.name ?? 'Bucket'} • ${formatDisplayDate(exp.date)}`,
        amountPaise: exp.amountPaise,
        type: 'expense' as const,
        icon: cat?.icon ?? 'wallet',
        color: bucket?.color ?? colors.primary,
      };
    });

    return [...incomeItems, ...expenseItems]
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
      .slice(0, 5);
  }, [incomes, expenses, categories, buckets, colors]);

  const handleConfirmSalary = async () => {
    if (!pendingSalaryStream) return;
    const entry = await confirmSalaryStream(pendingSalaryStream.id);
    if (entry) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSnackbarMessage(
        `Confirmed ${pendingSalaryStream.name} (${formatCurrency(
          entry.amountPaise
        )})`
      );
    }
  };

  const displayName = settings.userName || authUser?.name || 'Budgeto User';
  const userInitial = (displayName || 'B').charAt(0).toUpperCase();

  return (
    <LuxuryCanvas>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Immersive Cobalt-Violet Curved Hero Header */}
        <LinearGradient
          colors={[
            colors.heroDeepStart,
            colors.heroCobaltMid,
            colors.heroVioletEnd,
            '#181247',
          ]}
          locations={[0, 0.42, 0.78, 1]}
          start={{ x: 0.15, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={styles.heroShell}
        >
          <SafeAreaView edges={['top']}>
            <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm }}>
              {/* Top Nav Row */}
              <View style={styles.header}>
                <View style={styles.avatarCluster}>
                  <View style={styles.avatarCircle}>
                    <Text
                      style={[typography.bodySemibold, { color: colors.white }]}
                    >
                      {userInitial}
                    </Text>
                  </View>
                  <View style={{ marginLeft: spacing.sm }}>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.periwinkle },
                      ]}
                    >
                      {greeting}
                    </Text>
                    <Text
                      style={[
                        typography.bodySemibold,
                        { color: colors.white },
                      ]}
                    >
                      {displayName}
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={() => router.push('/settings')}
                  accessibilityRole="button"
                  accessibilityLabel="Open settings"
                  style={[
                    styles.glassIconBtn,
                    { minWidth: minTouchTarget, minHeight: minTouchTarget },
                  ]}
                >
                  <SettingsIcon size={20} color={colors.white} />
                </Pressable>
              </View>

              {/* Centered Hero Balance */}
              <View style={styles.heroBalanceCenter}>
                <Text
                  style={[
                    typography.bodyMedium,
                    { color: 'rgba(255,255,255,0.75)' },
                  ]}
                >
                  Available this month
                </Text>
                <AmountText
                  amountPaise={monthStats.availablePaise}
                  variant="display"
                  color={colors.white}
                  splitDecimals
                  animate
                  style={{ marginTop: 4, fontSize: 40, lineHeight: 46 }}
                />

                {/* Frosted Trend Pill */}
                <GlassSurface
                  tone="hero"
                  borderRadius={999}
                  style={{ marginTop: 12 }}
                  contentStyle={styles.frostedTrendPillInner}
                >
                  <TrendingUp size={13} color={colors.periwinkle} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.white, marginLeft: 6 },
                    ]}
                  >
                    Stable {formatCurrency(monthStats.stableIncomePaise)} •
                    Variable {formatCurrency(monthStats.variableIncomePaise)}
                  </Text>
                </GlassSurface>
              </View>

              {/* Layered Glass Mini Card Stack */}
              <View style={styles.cardStack}>
                <View style={styles.stackLayerBack} />
                <GlassSurface
                  tone="hero"
                  borderRadius={20}
                  style={{ width: '100%' }}
                  contentStyle={styles.stackLayerFrontInner}
                >
                  <View>
                    <Text
                      style={[
                        typography.caption,
                        { color: 'rgba(255,255,255,0.7)' },
                      ]}
                    >
                      MONTHLY INFLOW
                    </Text>
                    <AmountText
                      amountPaise={monthStats.totalIncomePaise}
                      variant="heading"
                      color={colors.white}
                      style={{ marginTop: 2 }}
                    />
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <Text
                      style={[
                        typography.caption,
                        { color: 'rgba(255,255,255,0.7)' },
                      ]}
                    >
                      SPENT
                    </Text>
                    <AmountText
                      amountPaise={monthStats.totalSpentPaise}
                      variant="heading"
                      color={colors.white}
                      style={{ marginTop: 2 }}
                    />
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text
                      style={[
                        typography.caption,
                        { color: 'rgba(255,255,255,0.7)' },
                      ]}
                    >
                      EMIs DUE
                    </Text>
                    <AmountText
                      amountPaise={monthStats.emiStatus.totalEmiDuePaise}
                      variant="heading"
                      color={colors.periwinkle}
                      style={{ marginTop: 2 }}
                    />
                  </View>
                </GlassSurface>
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Main Content Canvas */}
        <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.lg }}>
          {/* Action Pill Bar (Deposit / Move / Expense) */}
          <View style={styles.actionBar}>
            <Pressable
              onPress={() => setIncomeSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Add money"
              style={({ pressed }) => [
                styles.actionPill,
                {
                  backgroundColor: isDark
                    ? colors.glassFill
                    : colors.surfaceElevated,
                  borderColor: isDark ? colors.glassBorder : colors.border,
                  borderWidth: 1,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <ArrowDownLeft size={16} color={colors.text} />
              <Text
                style={[
                  typography.bodyMedium,
                  { color: colors.text, marginLeft: 6, fontSize: 14 },
                ]}
              >
                Add money
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setMoveSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Move money between buckets"
              style={({ pressed }) => [
                styles.actionIconPill,
                {
                  backgroundColor: isDark
                    ? colors.glassFill
                    : colors.surfaceElevated,
                  borderColor: isDark ? colors.glassBorder : colors.border,
                  borderWidth: 1,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <ArrowLeftRight size={17} color={colors.text} />
            </Pressable>

            <Pressable
              onPress={() => setExpenseSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Add expense"
              style={({ pressed }) => [
                styles.actionPill,
                {
                  backgroundColor: isDark
                    ? colors.glassFill
                    : colors.surfaceElevated,
                  borderColor: isDark ? colors.glassBorder : colors.border,
                  borderWidth: 1,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <ArrowUpRight size={16} color={colors.text} />
              <Text
                style={[
                  typography.bodyMedium,
                  { color: colors.text, marginLeft: 6, fontSize: 14 },
                ]}
              >
                Expense
              </Text>
            </Pressable>
          </View>

          {/* Dedicated Portfolio / Trading / Loans Quick Row */}
          <View style={[styles.actionBar, { marginTop: spacing.sm }]}>
            <Pressable
              onPress={() => router.push('/portfolio' as Href)}
              accessibilityRole="button"
              accessibilityLabel="Open portfolio"
              style={({ pressed }) => [
                styles.actionPill,
                {
                  backgroundColor: isDark
                    ? colors.glassFill
                    : colors.surfaceElevated,
                  borderColor: isDark ? colors.glassBorder : colors.border,
                  borderWidth: 1,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <PiggyBank size={16} color={colors.success} />
              <Text
                style={[
                  typography.bodyMedium,
                  { color: colors.text, marginLeft: 6, fontSize: 14 },
                ]}
              >
                Portfolio
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/trading?tab=journal')}
              accessibilityRole="button"
              accessibilityLabel="Open trading journal"
              style={({ pressed }) => [
                styles.actionPill,
                {
                  backgroundColor: isDark
                    ? colors.glassFill
                    : colors.surfaceElevated,
                  borderColor: isDark ? colors.glassBorder : colors.border,
                  borderWidth: 1,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <CandlestickChart size={16} color={colors.trading} />
              <Text
                style={[
                  typography.bodyMedium,
                  { color: colors.text, marginLeft: 6, fontSize: 14 },
                ]}
              >
                Trading
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/loans')}
              accessibilityRole="button"
              accessibilityLabel="Open loans and credit cards"
              style={({ pressed }) => [
                styles.actionPill,
                {
                  backgroundColor: isDark
                    ? colors.glassFill
                    : colors.surfaceElevated,
                  borderColor: isDark ? colors.glassBorder : colors.border,
                  borderWidth: 1,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <CreditCard size={16} color={colors.emis} />
              <Text
                style={[
                  typography.bodyMedium,
                  { color: colors.text, marginLeft: 6, fontSize: 14 },
                ]}
              >
                Cards
              </Text>
            </Pressable>
          </View>

          {/* Scheduled Stream Arrival Prompt */}
          {pendingSalaryStream ? (
            <Card
              style={{
                marginTop: spacing.lg,
                backgroundColor: colors.successSoft,
                borderColor: colors.success,
                borderWidth: 1,
              }}
            >
              <View style={styles.salaryPromptRow}>
                <CheckCircle2 size={20} color={colors.success} />
                <View style={{ flex: 1, marginLeft: spacing.md }}>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    Did {pendingSalaryStream.name} arrive?
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    {formatCurrency(pendingSalaryStream.defaultAmountPaise)}
                  </Text>
                </View>
                <Button
                  label="Confirm"
                  variant="primary"
                  onPress={handleConfirmSalary}
                />
              </View>
            </Card>
          ) : null}

          {/* EMI Funding Status & High Debt Warning */}
          {monthStats.emiStatus.totalEmiDuePaise > 0 ? (
            <Card
              style={{
                marginTop: spacing.md,
                backgroundColor: monthStats.emiStatus.highDebtLoad
                  ? colors.dangerSoft
                  : colors.emisSoft,
                borderColor: monthStats.emiStatus.highDebtLoad
                  ? colors.danger
                  : colors.emis,
                borderWidth: 1,
                padding: spacing.lg,
              }}
            >
              <View style={styles.emiStatusRow}>
                <AlertTriangle
                  size={18}
                  color={
                    monthStats.emiStatus.highDebtLoad
                      ? colors.danger
                      : colors.emis
                  }
                />
                <View style={{ flex: 1, marginLeft: spacing.sm }}>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    {monthStats.emiStatus.message}
                  </Text>
                  {monthStats.emiStatus.highDebtLoad ? (
                    <Pressable onPress={() => router.push('/loans')}>
                      <Text
                        style={[
                          typography.caption,
                          { color: colors.danger, marginTop: 2 },
                        ]}
                      >
                        High debt load (&gt;40% of stable income). Tap to open
                        Debt Payoff Planner →
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </Card>
          ) : null}

          {/* 2-Column Bucket Grid (Categories style from screenshots) */}
          <View style={[styles.sectionHeader, { marginTop: spacing.xxl }]}>
            <Text style={[typography.heading, { color: colors.text }]}>
              Buckets
            </Text>
            <Pressable
              onPress={() => router.push('/(tabs)/budget')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="View all buckets"
            >
              <Text style={[typography.caption, { color: colors.muted }]}>
                View All
              </Text>
            </Pressable>
          </View>

          <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
            {bucketPairs.map((pair, idx) => (
              <View key={idx} style={{ flexDirection: 'row', gap: spacing.sm }}>
                {pair.map((bucket) => (
                  <BucketCard
                    key={bucket.bucketId}
                    name={bucket.name}
                    icon={bucket.icon}
                    color={bucket.color}
                    allocatedPaise={bucket.allocatedPaise}
                    spentPaise={bucket.spentPaise}
                    tile
                    onPress={() => router.push(`/bucket/${bucket.bucketId}`)}
                  />
                ))}
                {pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
              </View>
            ))}
          </View>

          {/* Upcoming EMIs */}
          {loans.length > 0 ? (
            <>
              <View style={[styles.sectionHeader, { marginTop: spacing.xxl }]}>
                <Text style={[typography.heading, { color: colors.text }]}>
                  Upcoming EMIs
                </Text>
                <Pressable
                  onPress={() => router.push('/loans')}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Manage loans and EMIs"
                >
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    View All
                  </Text>
                </Pressable>
              </View>

              {monthStats.upcomingLoans.length > 0 ? (
                <Card glass style={{ marginTop: spacing.md }}>
                  <View style={{ gap: spacing.md }}>
                    {monthStats.upcomingLoans.map((loan) => (
                      <View key={loan.id} style={styles.emiRow}>
                        <Pressable
                          onPress={() =>
                            router.push({
                              pathname: '/loan/[id]',
                              params: { id: loan.id },
                            })
                          }
                          style={{ flex: 1 }}
                        >
                          <Text
                            style={[
                              typography.bodySemibold,
                              { color: colors.text },
                            ]}
                          >
                            {loan.name}
                          </Text>
                          <Text
                            style={[
                              typography.caption,
                              {
                                color:
                                  loan.dueStatus.status === 'overdue'
                                    ? colors.danger
                                    : colors.muted,
                              },
                            ]}
                          >
                            {loan.dueStatus.status === 'overdue'
                              ? `Overdue by ${loan.dueStatus.daysOverdue}d`
                              : loan.dueStatus.daysLeft === 0
                                ? 'Due today'
                                : `Due in ${loan.dueStatus.daysLeft}d`}{' '}
                            • {formatDisplayDate(loan.dueStatus.dueDateIso)}
                          </Text>
                        </Pressable>
                        <AmountText
                          amountPaise={loan.emiPaise}
                          variant="bodySemibold"
                          color={
                            loan.dueStatus.status === 'overdue'
                              ? colors.danger
                              : colors.emis
                          }
                        />
                        <Pressable
                          onPress={async () => {
                            if (loan.type === 'credit_card') {
                              setPayingLoan(loan);
                              return;
                            }
                            const undo = await markLoanEmiPaid({ loanId: loan.id });
                            if (undo) {
                              void Haptics.notificationAsync(
                                Haptics.NotificationFeedbackType.Success
                              );
                              setLoanUndoPayload(undo);
                              setSnackbarMessage(`Marked ${loan.name} EMI paid`);
                            }
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={
                            loan.type === 'credit_card'
                              ? `Repay ${loan.name}`
                              : `Mark ${loan.name} paid`
                          }
                          style={[
                            styles.markPaidBtn,
                            {
                              backgroundColor: colors.emisSoft,
                              borderRadius: radii.pill,
                              marginLeft: spacing.sm,
                              minHeight: 36,
                            },
                          ]}
                        >
                          <Text style={[typography.caption, { color: colors.emis }]}>
                            {loan.type === 'credit_card' ? 'Repay' : 'Mark paid'}
                          </Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                </Card>
              ) : (
                <Card
                  glass
                  onPress={() => router.push('/loans')}
                  style={{ marginTop: spacing.md }}
                >
                  <Text style={[typography.body, { color: colors.muted }]}>
                    All EMIs paid for this month! Tap to view payoff schedule.
                  </Text>
                </Card>
              )}
            </>
          ) : null}

          {/* Invest Plans & Manual SIPs */}
          <View style={[styles.sectionHeader, { marginTop: spacing.xxl }]}>
            <Text style={[typography.heading, { color: colors.text }]}>
              Daily Invest & Monthly SIPs
            </Text>
            <Pressable
              onPress={() => router.push('/portfolio' as Href)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Open invest plans and portfolio"
            >
              <Text style={[typography.caption, { color: colors.muted }]}>
                Portfolio
              </Text>
            </Pressable>
          </View>

          <Card glass style={{ marginTop: spacing.md }}>
            {holdings.some(
              (h) => h.cadence === 'daily' || h.cadence === 'monthly' || h.sipDayOfMonth
            ) ? (
              <View style={{ gap: spacing.sm }}>
                {holdings
                  .filter(
                    (h) =>
                      h.cadence === 'daily' ||
                      h.cadence === 'monthly' ||
                      h.sipDayOfMonth
                  )
                  .slice(0, 3)
                  .map((h) => {
                    const planStatus = getHoldingPeriodStatus(h, todayIso);
                    const isPaid = planStatus === 'paid';
                    const isNotPaid = planStatus === 'not_paid';
                    return (
                      <View
                        key={h.id}
                        style={{
                          paddingVertical: 6,
                          gap: 6,
                        }}
                      >
                        <Pressable
                          onPress={() => router.push('/portfolio' as Href)}
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                typography.bodySemibold,
                                { color: colors.text },
                              ]}
                            >
                              {h.name}
                            </Text>
                            <Text
                              style={[typography.caption, { color: colors.muted }]}
                            >
                              {h.cadence === 'daily'
                                ? `Daily bank invest${
                                    h.accountName ? ` • ${h.accountName}` : ''
                                  }`
                                : `Monthly SIP • Day ${h.sipDayOfMonth ?? '—'}${
                                    h.accountName ? ` • ${h.accountName}` : ''
                                  }`}
                            </Text>
                          </View>
                          {h.installmentPaise ? (
                            <AmountText
                              amountPaise={h.installmentPaise}
                              variant="bodySemibold"
                              color={colors.primary}
                            />
                          ) : null}
                        </Pressable>

                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <Pressable
                            onPress={() => {
                              void setHoldingPaymentStatus({
                                holdingId: h.id,
                                dateIso: todayIso,
                                status: isPaid ? 'pending' : 'paid',
                              });
                              setSnackbarMessage(
                                isPaid
                                  ? `Cleared status for ${h.name}`
                                  : `Marked ${h.name} Paid`
                              );
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Mark ${h.name} paid`}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              paddingHorizontal: 10,
                              paddingVertical: 4,
                              borderRadius: radii.pill,
                              borderWidth: 1,
                              backgroundColor: isPaid
                                ? colors.successSoft
                                : colors.surfaceElevated,
                              borderColor: isPaid
                                ? colors.success
                                : colors.border,
                            }}
                          >
                            <Check
                              size={12}
                              color={isPaid ? colors.success : colors.muted}
                            />
                            <Text
                              style={[
                                typography.caption,
                                {
                                  color: isPaid ? colors.success : colors.text,
                                  fontSize: 11,
                                },
                              ]}
                            >
                              Paid
                            </Text>
                          </Pressable>

                          <Pressable
                            onPress={() => {
                              void setHoldingPaymentStatus({
                                holdingId: h.id,
                                dateIso: todayIso,
                                status: isNotPaid ? 'pending' : 'not_paid',
                              });
                              setSnackbarMessage(
                                isNotPaid
                                  ? `Cleared status for ${h.name}`
                                  : `Marked ${h.name} Not Paid`
                              );
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={`Mark ${h.name} not paid`}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              paddingHorizontal: 10,
                              paddingVertical: 4,
                              borderRadius: radii.pill,
                              borderWidth: 1,
                              backgroundColor: isNotPaid
                                ? colors.dangerSoft
                                : colors.surfaceElevated,
                              borderColor: isNotPaid
                                ? colors.danger
                                : colors.border,
                            }}
                          >
                            <X
                              size={12}
                              color={isNotPaid ? colors.danger : colors.muted}
                            />
                            <Text
                              style={[
                                typography.caption,
                                {
                                  color: isNotPaid ? colors.danger : colors.text,
                                  fontSize: 11,
                                },
                              ]}
                            >
                              Not Paid
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <Button
                    label="+ Daily Plan"
                    variant="secondary"
                    onPress={() =>
                      router.push('/portfolio?openAdd=daily' as Href)
                    }
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="+ Monthly SIP"
                    variant="secondary"
                    onPress={() =>
                      router.push('/portfolio?openAdd=monthly' as Href)
                    }
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            ) : (
              <View style={{ gap: spacing.sm }}>
                <Text style={[typography.body, { color: colors.muted }]}>
                  Manually add your bank Daily Invest Plan or Monthly SIPs with
                  3-day, 1-day, and due-day alerts.
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button
                    label="+ Daily Bank Plan"
                    variant="primary"
                    onPress={() =>
                      router.push('/portfolio?openAdd=daily' as Href)
                    }
                    style={{ flex: 1 }}
                  />
                  <Button
                    label="+ Monthly SIP"
                    variant="secondary"
                    onPress={() =>
                      router.push('/portfolio?openAdd=monthly' as Href)
                    }
                    style={{ flex: 1 }}
                  />
                </View>
              </View>
            )}
          </Card>

          {/* Goals Carousel */}
          <View style={[styles.sectionHeader, { marginTop: spacing.xxl }]}>
            <Text style={[typography.heading, { color: colors.text }]}>
              Goals
            </Text>
            <Pressable
              onPress={() => router.push('/(tabs)/goals')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="See all goals"
            >
              <Text style={[typography.caption, { color: colors.muted }]}>
                View All
              </Text>
            </Pressable>
          </View>

          {goals.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.md, paddingTop: spacing.md }}
            >
              {goals.map((goal) => (
                <GoalCard
                  key={goal.id}
                  name={goal.name}
                  icon={goal.icon}
                  savedPaise={goal.savedPaise}
                  targetPaise={goal.targetPaise}
                  status={getGoalTrackStatus(goal, now)}
                  width={196}
                  onPress={() =>
                    router.push({
                      pathname: '/goal/[id]',
                      params: { id: goal.id },
                    })
                  }
                />
              ))}
            </ScrollView>
          ) : (
            <Card glass style={{ marginTop: spacing.md }}>
              <EmptyState
                title="No goals yet"
                description="Create your Emergency Fund or first savings goal in the Goals tab."
                actionLabel="Open Goals"
                onAction={() => router.push('/(tabs)/goals')}
              />
            </Card>
          )}

          {/* Recent Transactions */}
          <View style={[styles.sectionHeader, { marginTop: spacing.xxl }]}>
            <Text style={[typography.heading, { color: colors.text }]}>
              Recent Transactions
            </Text>
            <Pressable
              onPress={() => router.push('/expenses')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="See all transactions"
            >
              <Text style={[typography.caption, { color: colors.muted }]}>
                View All
              </Text>
            </Pressable>
          </View>

          {recentActivity.length > 0 ? (
            <Card glass padded={false} style={{ marginTop: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.sm }}>
              {recentActivity.map((item) => (
                <TransactionRow
                  key={item.id}
                  title={item.title}
                  subtitle={item.subtitle}
                  amountPaise={item.amountPaise}
                  type={item.type}
                  icon={item.icon}
                  color={item.color}
                />
              ))}
            </Card>
          ) : (
            <Card glass style={{ marginTop: spacing.md }}>
              <EmptyState
                title="No transactions yet"
                description="Tap Add money or the + button to log your first entry."
              />
            </Card>
          )}
        </View>
      </ScrollView>

      {/* Dynamic Adaptive Floating "+" Speed Dial */}
      {fabOpen ? (
        <View style={styles.fabMenu}>
          {visibleQuickActions.includes('add_income') ? (
            <FabOption
              label="Add income"
              icon={<ArrowDownLeft size={18} color={colors.success} />}
              onPress={() => {
                setFabOpen(false);
                setIncomeSheetOpen(true);
              }}
            />
          ) : null}
          {visibleQuickActions.includes('add_gig') ? (
            <FabOption
              label="Add delivery earnings"
              icon={<Bike size={18} color={colors.primary} />}
              onPress={() => {
                setFabOpen(false);
                setGigSheetOpen(true);
              }}
            />
          ) : null}
          {visibleQuickActions.includes('add_expense') ? (
            <FabOption
              label="Add expense"
              icon={<ArrowUpRight size={18} color={colors.danger} />}
              onPress={() => {
                setFabOpen(false);
                setExpenseSheetOpen(true);
              }}
            />
          ) : null}
          {visibleQuickActions.includes('add_trade') ? (
            <FabOption
              label="Add trade"
              icon={<CandlestickChart size={18} color={colors.trading} />}
              onPress={() => {
                setFabOpen(false);
                setTradeSheetOpen(true);
              }}
            />
          ) : null}
          {visibleQuickActions.includes('pay_emi') ? (
            <FabOption
              label="Pay EMI"
              icon={<CreditCard size={18} color={colors.emis} />}
              onPress={() => {
                setFabOpen(false);
                const activeLoans = loans.filter((l) => l.outstandingPaise > 0);
                if (activeLoans.length > 1) {
                  setPickLoanSheetOpen(true);
                } else if (activeLoans[0]) {
                  setPayingLoan(activeLoans[0]);
                } else {
                  router.push('/loans');
                }
              }}
            />
          ) : null}
        </View>
      ) : null}

      <Pressable
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setFabOpen((prev) => !prev);
        }}
        accessibilityRole="button"
        accessibilityLabel={fabOpen ? 'Close quick actions' : 'Open quick actions'}
        style={[
          styles.fab,
          shadows.floating,
          { backgroundColor: colors.obsidian },
        ]}
      >
        {fabOpen ? (
          <X size={22} color={colors.white} />
        ) : (
          <Plus size={24} color={colors.white} />
        )}
      </Pressable>

      <AddIncomeSheet
        visible={incomeSheetOpen}
        onClose={() => setIncomeSheetOpen(false)}
        onSaved={(amt) =>
          setSnackbarMessage(`Added & split ${formatCurrency(amt)}`)
        }
      />

      <AddGigSheet
        visible={gigSheetOpen}
        onClose={() => setGigSheetOpen(false)}
        onSaved={(net) =>
          setSnackbarMessage(`Logged ${formatCurrency(net)} net delivery profit`)
        }
      />

      <QuickAddExpenseSheet
        visible={expenseSheetOpen}
        onClose={() => setExpenseSheetOpen(false)}
        onSaved={(msg) => setSnackbarMessage(msg)}
      />

      <MoveMoneySheet
        visible={moveSheetOpen}
        onClose={() => setMoveSheetOpen(false)}
        bucketSummaries={visibleBuckets}
        onMoved={(msg) => setSnackbarMessage(msg)}
      />

      <AddTradeSheet
        visible={tradeSheetOpen}
        onClose={() => setTradeSheetOpen(false)}
        onSaved={(t) =>
          setSnackbarMessage(
            `Logged ${t.symbol} (${t.realizedPnlPaise >= 0 ? '+' : ''
            }${formatCurrency(t.realizedPnlPaise)})`
          )
        }
      />

      <PayEmiSheet
        visible={payingLoan !== null}
        onClose={() => setPayingLoan(null)}
        loan={payingLoan}
        onPaid={(msg, undo) => {
          setLoanUndoPayload(undo);
          setSnackbarMessage(msg);
        }}
      />

      <PickLoanToPaySheet
        visible={pickLoanSheetOpen}
        onClose={() => setPickLoanSheetOpen(false)}
        loans={loans}
        onSelectLoan={(loan) => setPayingLoan(loan)}
      />

      <Snackbar
        visible={snackbarMessage !== null || lastAutoPostedCount > 0}
        message={
          snackbarMessage ??
          `Auto-logged ${lastAutoPostedCount} recurring expense${lastAutoPostedCount === 1 ? '' : 's'
          }`
        }
        durationMs={loanUndoPayload ? 10000 : 4000}
        actionLabel={loanUndoPayload ? 'Undo' : undefined}
        onAction={
          loanUndoPayload
            ? () => {
              void undoLoanPayment(loanUndoPayload);
              setLoanUndoPayload(null);
            }
            : undefined
        }
        onDismiss={() => {
          setSnackbarMessage(null);
          setLoanUndoPayload(null);
          if (lastAutoPostedCount > 0) {
            clearAutoPostedNotice();
          }
        }}
        tone="success"
      />
    </LuxuryCanvas>
  );
}

function FabOption({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  const { colors, typography, radii, shadows, minTouchTarget } = useAppTheme();

  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.fabMenuItem,
        shadows.card,
        {
          backgroundColor: colors.card,
          borderRadius: radii.pill,
          borderColor: colors.border,
          borderWidth: 1,
          minHeight: minTouchTarget,
        },
      ]}
    >
      {icon}
      <Text style={[typography.bodyMedium, { color: colors.text, marginLeft: 8 }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heroShell: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    paddingBottom: 22,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(151, 178, 255, 0.14)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  avatarCluster: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassIconBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBalanceCenter: {
    alignItems: 'center',
    marginTop: 18,
  },
  frostedTrendPillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  cardStack: {
    marginTop: 22,
    alignItems: 'center',
  },
  stackLayerBack: {
    width: '90%',
    height: 16,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  stackLayerFrontInner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    borderRadius: 999,
    paddingHorizontal: 14,
  },
  actionIconPill: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  salaryPromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emiStatusRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  emiRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  markPaidBtn: {
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 84,
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabMenu: {
    position: 'absolute',
    right: 20,
    bottom: 148,
    alignItems: 'flex-end',
    gap: 8,
  },
  fabMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
});
