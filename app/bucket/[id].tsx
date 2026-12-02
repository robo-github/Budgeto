import { Stack, useLocalSearchParams } from 'expo-router';
import { ArrowLeftRight, FolderPlus, Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  AmountText,
  Button,
  Card,
  Chip,
  EmptyState,
  IconBadge,
  ProgressBar,
  Snackbar,
  TransactionRow,
} from '@/components';
import { CategoryManagerSheet, MoveMoneySheet } from '@/features/buckets';
import { QuickAddExpenseSheet } from '@/features/expenses';
import { AddLoanSheet, PayEmiSheet } from '@/features/loans';
import {
  computeBucketMonthlyTrend,
  computeMonthBucketSummaries,
  getLoanDueStatus,
} from '@/lib/calculations';
import {
  formatCurrency,
  formatDisplayDate,
  toISODateString,
  toMonthKey,
} from '@/lib/formatters';
import { LoanPaymentUndoPayload, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Loan } from '@/types';

export default function BucketDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, typography, spacing, radii } = useAppTheme();

  const buckets = useFinanceStore((s) => s.buckets);
  const categories = useFinanceStore((s) => s.categories);
  const incomes = useFinanceStore((s) => s.incomes);
  const expenses = useFinanceStore((s) => s.expenses);
  const bucketTransfers = useFinanceStore((s) => s.bucketTransfers);
  const loans = useFinanceStore((s) => s.loans);
  const undoLoanPayment = useFinanceStore((s) => s.undoLoanPayment);

  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [catSheetOpen, setCatSheetOpen] = useState(false);
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [addLoanOpen, setAddLoanOpen] = useState(false);
  const [payingLoan, setPayingLoan] = useState<Loan | null>(null);
  const [undoPayload, setUndoPayload] = useState<LoanPaymentUndoPayload | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  const currentMonthKey = toMonthKey(toISODateString(new Date()));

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

  const bucket = buckets.find((b) => b.id === id);
  const summary = bucketSummaries.find((b) => b.bucketId === id);

  const trend = useMemo(() => {
    if (!bucket) return [];
    return computeBucketMonthlyTrend({
      bucket,
      incomes,
      expenses,
      transfers: bucketTransfers,
      monthsCount: 6,
    });
  }, [bucket, incomes, expenses, bucketTransfers]);

  const maxTrendValue = useMemo(
    () =>
      Math.max(
        1,
        ...trend.flatMap((t) => [t.allocatedPaise, t.spentPaise])
      ),
    [trend]
  );

  const bucketCategories = useMemo(
    () => categories.filter((c) => c.bucketId === id),
    [categories, id]
  );

  const bucketActivity = useMemo(() => {
    if (!bucket) return [];
    const catMap = new Map(categories.map((c) => [c.id, c]));

    const expRows = expenses
      .filter((e) => e.bucketId === bucket.id)
      .map((e) => {
        const cat = catMap.get(e.categoryId);
        return {
          id: e.id,
          sortKey: `${e.date}-${e.createdAt}`,
          title: e.note || cat?.name || 'Expense',
          subtitle: `${cat?.name ?? bucket.name} • ${formatDisplayDate(e.date)}`,
          amountPaise: e.amountPaise,
          type: 'expense' as const,
          icon: cat?.icon ?? bucket.icon,
          color: bucket.color,
        };
      });

    const transferRows = bucketTransfers
      .filter((t) => t.toBucketId === bucket.id || t.fromBucketId === bucket.id)
      .map((t) => {
        const incoming = t.toBucketId === bucket.id;
        return {
          id: t.id,
          sortKey: `${t.date}-tr`,
          title: t.note || (incoming ? 'Transfer in' : 'Transfer out'),
          subtitle: `Bucket transfer • ${formatDisplayDate(t.date)}`,
          amountPaise: t.amountPaise,
          type: incoming ? ('income' as const) : ('transfer' as const),
          icon: 'arrow-left-right',
          color: incoming ? colors.success : colors.muted,
        };
      });

    return [...expRows, ...transferRows].sort((a, b) =>
      b.sortKey.localeCompare(a.sortKey)
    );
  }, [bucket, expenses, bucketTransfers, categories, colors]);

  if (!bucket || !summary) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: colors.background, padding: spacing.xl },
        ]}
      >
        <EmptyState
          title="Bucket not found"
          description="This bucket may have been removed."
        />
      </View>
    );
  }

  const isOverspent = summary.warningLevel === 'overspent';
  const isLimit = summary.warningLevel === 'limit_100';
  const isWarning = summary.warningLevel === 'warning_80';

  const statusColor =
    isOverspent || isLimit
      ? colors.danger
      : isWarning
      ? colors.warning
      : bucket.color;

  return (
    <>
      <Stack.Screen options={{ title: bucket.name }} />
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{
          padding: spacing.xl,
          gap: spacing.lg,
          paddingBottom: spacing.xxxl,
        }}
      >
        {/* Summary Card */}
        <Card>
          <View style={styles.topRow}>
            <IconBadge icon={bucket.icon} color={bucket.color} size={48} />
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                {isOverspent ? 'OVERSPENT BY' : 'REMAINING THIS MONTH'}
              </Text>
              <AmountText
                amountPaise={summary.remainingPaise}
                variant="title"
                color={isOverspent ? colors.danger : colors.text}
              />
            </View>
          </View>

          <ProgressBar
            progress={Math.min(1, summary.usageRatio)}
            color={statusColor}
            height={10}
            style={{ marginTop: spacing.lg }}
          />

          <View style={[styles.statsRow, { marginTop: spacing.md }]}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Allocated: {formatCurrency(summary.allocatedPaise)}
            </Text>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Spent: {formatCurrency(summary.spentPaise)} (
              {Math.round(summary.usageRatio * 100)}%)
            </Text>
          </View>

          {isOverspent || isLimit || isWarning ? (
            <View
              style={[
                styles.warningBox,
                {
                  marginTop: spacing.md,
                  borderRadius: radii.chip,
                  padding: spacing.md,
                  backgroundColor:
                    isOverspent || isLimit
                      ? colors.dangerSoft
                      : colors.warningSoft,
                },
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color:
                      isOverspent || isLimit ? colors.danger : colors.warning,
                  },
                ]}
              >
                {isOverspent
                  ? 'You overspent this bucket. Move money from another bucket to cover the difference.'
                  : isLimit
                  ? 'Limit reached (100% used).'
                  : 'Amber warning: over 80% of this bucket is used.'}
              </Text>
            </View>
          ) : null}

          <View style={[styles.btnRow, { marginTop: spacing.lg, gap: 10 }]}>
            <Button
              label="Add expense"
              leftIcon={<Plus size={16} color={colors.white} />}
              onPress={() => setExpenseSheetOpen(true)}
              style={{ flex: 1 }}
            />
            <Button
              label={isOverspent ? 'Cover' : 'Move money'}
              variant="secondary"
              leftIcon={<ArrowLeftRight size={16} color={colors.primary} />}
              onPress={() => setMoveSheetOpen(true)}
              style={{ flex: 1 }}
            />
          </View>
        </Card>

        {/* Dynamic Per-Loan Breakdown when viewing EMIs bucket */}
        {bucket.type === 'emis' ? (
          <Card>
            <View style={styles.sectionHeader}>
              <Text style={[typography.heading, { color: colors.text }]}>
                Active Loans ({loans.filter((l) => l.outstandingPaise > 0).length})
              </Text>
              <Button
                label="Add loan"
                variant="ghost"
                leftIcon={<Plus size={16} color={colors.emis} />}
                onPress={() => setAddLoanOpen(true)}
              />
            </View>
            {loans.filter((l) => l.outstandingPaise > 0).length > 0 ? (
              <View style={{ gap: spacing.md, marginTop: spacing.sm }}>
                {loans
                  .filter((l) => l.outstandingPaise > 0)
                  .map((loan) => {
                    const due = getLoanDueStatus(loan);
                    return (
                      <View
                        key={loan.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingVertical: spacing.xs,
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              typography.bodySemibold,
                              { color: colors.text },
                            ]}
                          >
                            {loan.name}
                          </Text>
                          <Text
                            style={[typography.caption, { color: colors.muted }]}
                          >
                            {loan.type.replace('_', ' ')} •{' '}
                            {due.status === 'paid'
                              ? 'Paid this month'
                              : due.status === 'overdue'
                              ? `Overdue ${due.daysOverdue}d`
                              : `Due ${formatDisplayDate(due.dueDateIso)}`}
                          </Text>
                        </View>
                        <AmountText
                          amountPaise={loan.emiPaise}
                          variant="bodySemibold"
                          color={colors.emis}
                          style={{ marginRight: spacing.sm }}
                        />
                        {due.status !== 'paid' ? (
                          <Button
                            label="Pay"
                            variant="secondary"
                            onPress={() => setPayingLoan(loan)}
                          />
                        ) : (
                          <Chip label="Paid" selected accentColor={colors.success} />
                        )}
                      </View>
                    );
                  })}
              </View>
            ) : (
              <Text style={[typography.body, { color: colors.muted, marginTop: spacing.xs }]}>
                No active loans yet. Tap Add loan to track Home, Bike, or Personal EMIs.
              </Text>
            )}
          </Card>
        ) : null}

        {/* Sub-categories */}
        <Card>
          <View style={styles.sectionHeader}>
            <Text style={[typography.heading, { color: colors.text }]}>
              Sub-categories
            </Text>
            <Button
              label="Manage"
              variant="ghost"
              leftIcon={<FolderPlus size={16} color={colors.primary} />}
              onPress={() => setCatSheetOpen(true)}
            />
          </View>
          <View style={[styles.chipRow, { marginTop: spacing.sm }]}>
            {bucketCategories.map((cat) => (
              <Chip key={cat.id} label={cat.name} />
            ))}
          </View>
        </Card>

        {/* 6-month trend */}
        <Card>
          <Text style={[typography.heading, { color: colors.text }]}>
            6-Month Trend
          </Text>
          <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
            Allocated vs Spent
          </Text>
          <View style={[styles.trendRow, { marginTop: spacing.lg }]}>
            {trend.map((pt) => {
              const allocH = Math.max(
                4,
                Math.round((pt.allocatedPaise / maxTrendValue) * 72)
              );
              const spentH = Math.max(
                4,
                Math.round((pt.spentPaise / maxTrendValue) * 72)
              );
              return (
                <View key={pt.monthKey} style={styles.trendCol}>
                  <View style={styles.trendBars}>
                    <View
                      style={{
                        width: 10,
                        height: allocH,
                        backgroundColor: `${bucket.color}55`,
                        borderRadius: 4,
                      }}
                    />
                    <View
                      style={{
                        width: 10,
                        height: spentH,
                        backgroundColor: bucket.color,
                        borderRadius: 4,
                      }}
                    />
                  </View>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.muted, marginTop: 6, fontSize: 11 },
                    ]}
                  >
                    {pt.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>

        {/* Transactions */}
        <Card>
          <Text
            style={[
              typography.heading,
              { color: colors.text, marginBottom: spacing.sm },
            ]}
          >
            Transactions
          </Text>
          {bucketActivity.length > 0 ? (
            bucketActivity.map((item) => (
              <TransactionRow
                key={item.id}
                title={item.title}
                subtitle={item.subtitle}
                amountPaise={item.amountPaise}
                type={item.type}
                icon={item.icon}
                color={item.color}
              />
            ))
          ) : (
            <EmptyState
              title="No activity yet"
              description="Expenses and transfers in this bucket will appear here."
            />
          )}
        </Card>
      </ScrollView>

      <MoveMoneySheet
        visible={moveSheetOpen}
        onClose={() => setMoveSheetOpen(false)}
        bucketSummaries={bucketSummaries}
        initialToBucketId={bucket.id}
        onMoved={(msg) => setToast(msg)}
      />

      <CategoryManagerSheet
        visible={catSheetOpen}
        onClose={() => setCatSheetOpen(false)}
        bucketId={bucket.id}
        bucketName={bucket.name}
        bucketColor={bucket.color}
      />

      <QuickAddExpenseSheet
        visible={expenseSheetOpen}
        onClose={() => setExpenseSheetOpen(false)}
        defaultBucketId={bucket.id}
        onSaved={(msg) => setToast(msg)}
      />

      <AddLoanSheet
        visible={addLoanOpen}
        onClose={() => setAddLoanOpen(false)}
        onSaved={(name) => setToast(`Added loan: ${name}`)}
      />

      <PayEmiSheet
        visible={payingLoan !== null}
        onClose={() => setPayingLoan(null)}
        loan={payingLoan}
        onPaid={(msg, undo) => {
          setUndoPayload(undo);
          setToast(msg);
        }}
      />

      <Snackbar
        visible={toast !== null}
        message={toast ?? ''}
        durationMs={undoPayload ? 10000 : 4000}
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  warningBox: {},
  btnRow: {
    flexDirection: 'row',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  trendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  trendCol: {
    flex: 1,
    alignItems: 'center',
  },
  trendBars: {
    height: 76,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
});
