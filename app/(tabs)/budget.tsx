import { useRouter } from 'expo-router';
import {
  ArrowLeftRight,
  Bike,
  CreditCard,
  Plus,
  Receipt,
  Repeat,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AmountText,
  BucketCard,
  Button,
  Card,
  DonutChart,
  IconBadge,
  Snackbar,
} from '@/components';
import { MoveMoneySheet } from '@/features/buckets';
import { RecurringExpensesSheet } from '@/features/expenses';
import { AddGigSheet, ManageStreamsSheet } from '@/features/income';
import {
  calculateGigSummary,
  computeMonthBucketSummaries,
  filterVisibleBucketSummaries,
} from '@/lib/calculations';
import { formatCurrency, toISODateString, toMonthKey } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function BudgetScreen() {
  const router = useRouter();
  const { colors, typography, spacing, radii } = useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const buckets = useFinanceStore((s) => s.buckets);
  const incomeStreams = useFinanceStore((s) => s.incomeStreams);
  const incomes = useFinanceStore((s) => s.incomes);
  const expenses = useFinanceStore((s) => s.expenses);
  const bucketTransfers = useFinanceStore((s) => s.bucketTransfers);
  const loans = useFinanceStore((s) => s.loans);
  const confirmSalaryStream = useFinanceStore((s) => s.confirmSalaryStream);

  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [streamsSheetOpen, setStreamsSheetOpen] = useState(false);
  const [gigSheetOpen, setGigSheetOpen] = useState(false);
  const [recurringSheetOpen, setRecurringSheetOpen] = useState(false);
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

  const visibleBuckets = useMemo(
    () =>
      filterVisibleBucketSummaries({
        summaries: bucketSummaries,
        loans,
        settings,
      }),
    [bucketSummaries, loans, settings]
  );

  const totalAllocatedPaise = useMemo(
    () => visibleBuckets.reduce((sum, b) => sum + b.allocatedPaise, 0),
    [visibleBuckets]
  );

  const gigSummary = useMemo(
    () => calculateGigSummary(incomes, expenses),
    [incomes, expenses]
  );

  const maxWeeklyGigNet = useMemo(
    () =>
      Math.max(
        1,
        ...gigSummary.dailyBreakdown.map((d) => Math.max(0, d.netPaise))
      ),
    [gigSummary]
  );

  const { needs, wants, savings } = settings.splitRatio;

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.md,
          paddingBottom: spacing.xxxl,
        }}
      >
        <Text style={[typography.title, { color: colors.text }]}>Budget</Text>
        <Text style={[typography.body, { color: colors.muted, marginTop: 4 }]}>
          Smart Split: EMIs → Needs → Emergency Fund → {needs}/{wants}/{savings}
        </Text>

        {/* Donut */}
        <Card style={{ marginTop: spacing.xl, alignItems: 'center' }}>
          <DonutChart
            slices={visibleBuckets.map((b) => ({
              id: b.bucketId,
              label: b.name,
              value:
                totalAllocatedPaise > 0
                  ? b.allocatedPaise
                  : b.type === 'needs'
                  ? needs
                  : b.type === 'wants'
                  ? wants
                  : b.type === 'savings'
                  ? savings
                  : 0,
              color: b.color,
            }))}
            centerTitle={formatCurrency(totalAllocatedPaise)}
            centerSubtitle="Allocated"
          />

          <View style={[styles.actionsRow, { marginTop: spacing.lg }]}>
            <Button
              label="Move money"
              variant="secondary"
              leftIcon={<ArrowLeftRight size={16} color={colors.primary} />}
              onPress={() => setMoveSheetOpen(true)}
              style={{ flex: 1 }}
            />
            <Button
              label="Add stream"
              variant="secondary"
              leftIcon={<Plus size={16} color={colors.primary} />}
              onPress={() => setStreamsSheetOpen(true)}
              style={{ flex: 1 }}
            />
          </View>
          <View style={[styles.actionsRow, { marginTop: spacing.sm }]}>
            <Button
              label="Expenses"
              variant="ghost"
              leftIcon={<Receipt size={16} color={colors.text} />}
              onPress={() => router.push('/expenses')}
              style={{ flex: 1 }}
            />
            <Button
              label="Recurring"
              variant="ghost"
              leftIcon={<Repeat size={16} color={colors.text} />}
              onPress={() => setRecurringSheetOpen(true)}
              style={{ flex: 1 }}
            />
            <Button
              label="Loans"
              variant="ghost"
              leftIcon={<CreditCard size={16} color={colors.emis} />}
              onPress={() => router.push('/loans')}
              style={{ flex: 1 }}
            />
          </View>
        </Card>

        {/* Visible Buckets */}
        <View style={{ marginTop: spacing.xl }}>
          {visibleBuckets.map((bucket) => (
            <BucketCard
              key={bucket.bucketId}
              name={bucket.name}
              icon={bucket.icon}
              color={bucket.color}
              allocatedPaise={bucket.allocatedPaise}
              spentPaise={bucket.spentPaise}
              onPress={() => router.push(`/bucket/${bucket.bucketId}`)}
            />
          ))}
        </View>

        {/* Gig / Delivery Profit & Weekly Chart (only if enabled or logged) */}
        {settings.enabledModules.gigWork ||
        gigSummary.entryCount > 0 ||
        incomeStreams.some((s) => s.active && s.type === 'gig') ? (
          <Card style={{ marginTop: spacing.md }}>
            <View style={styles.sectionHeader}>
              <View style={styles.titleWithIcon}>
                <Bike size={18} color={colors.primary} />
                <Text
                  style={[
                    typography.heading,
                    { color: colors.text, marginLeft: 8 },
                  ]}
                >
                  Gig & Delivery Net Profit
                </Text>
              </View>
              <Button
                label="Log shift"
                variant="secondary"
                onPress={() => setGigSheetOpen(true)}
              />
            </View>

            <View style={[styles.gigStatsRow, { marginTop: spacing.lg }]}>
              <View style={styles.gigStat}>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Net Profit
                </Text>
                <AmountText
                  amountPaise={gigSummary.netProfitPaise}
                  variant="heading"
                  color={colors.success}
                />
              </View>
              <View style={styles.gigStat}>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Per Hour
                </Text>
                <AmountText
                  amountPaise={gigSummary.netPerHourPaise}
                  variant="heading"
                  color={colors.text}
                />
              </View>
              <View style={styles.gigStat}>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Per Day
                </Text>
                <AmountText
                  amountPaise={gigSummary.netPerDayPaise}
                  variant="heading"
                  color={colors.text}
                />
              </View>
            </View>

            {/* 7-day bar chart */}
            <View
              style={[
                styles.weeklyBars,
                {
                  marginTop: spacing.lg,
                  paddingTop: spacing.md,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                },
              ]}
            >
              {gigSummary.dailyBreakdown.map((day) => {
                const heightPct =
                  day.netPaise > 0
                    ? Math.max(10, Math.round((day.netPaise / maxWeeklyGigNet) * 64))
                    : 4;
                return (
                  <View key={day.date} style={styles.barCol}>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            height: heightPct,
                            backgroundColor:
                              day.netPaise > 0 ? colors.success : colors.border,
                            borderRadius: radii.sm,
                          },
                        ]}
                      />
                    </View>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.muted, marginTop: 4, fontSize: 11 },
                      ]}
                    >
                      {day.label}
                    </Text>
                  </View>
                );
              })}
            </View>

            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: spacing.md },
              ]}
            >
              Tax set-aside reserved:{' '}
              {formatCurrency(gigSummary.totalTaxSetAsidePaise)}. Gig and
              trading income may be taxable — check with a tax professional.
            </Text>
          </Card>
        ) : null}

        {/* Income Streams List */}
        {incomeStreams.length > 0 ? (
          <Card style={{ marginTop: spacing.lg }}>
            <Text style={[typography.heading, { color: colors.text }]}>
              Income Streams
            </Text>
            <View style={{ marginTop: spacing.md, gap: spacing.md }}>
              {incomeStreams.map((stream) => {
                const confirmedThisMonth =
                  stream.lastConfirmedMonth === currentMonthKey;
                return (
                  <View key={stream.id} style={styles.streamRow}>
                    <IconBadge
                      icon={stream.type === 'gig' ? 'bike' : 'briefcase'}
                      color={colors.primary}
                      size={40}
                    />
                    <View style={{ flex: 1, marginLeft: spacing.md }}>
                      <Text style={[typography.bodySemibold, { color: colors.text }]}>
                        {stream.name}
                      </Text>
                      <Text style={[typography.caption, { color: colors.muted }]}>
                        {stream.type === 'salary' || stream.type === 'rental'
                          ? `${stream.type.toUpperCase()} • Day ${
                              stream.creditDayOfMonth ?? 1
                            } • ${formatCurrency(stream.defaultAmountPaise)}`
                          : `${stream.type.toUpperCase()} • Variable stream`}
                      </Text>
                    </View>
                    {(stream.type === 'salary' || stream.type === 'rental') &&
                    stream.defaultAmountPaise > 0 ? (
                      <Button
                        label={confirmedThisMonth ? 'Received' : 'Confirm'}
                        variant={confirmedThisMonth ? 'ghost' : 'secondary'}
                        disabled={confirmedThisMonth}
                        onPress={async () => {
                          await confirmSalaryStream(stream.id);
                          setToast(`Confirmed ${stream.name}`);
                        }}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </Card>
        ) : null}
      </ScrollView>

      <MoveMoneySheet
        visible={moveSheetOpen}
        onClose={() => setMoveSheetOpen(false)}
        bucketSummaries={visibleBuckets}
        onMoved={(msg) => setToast(msg)}
      />

      <ManageStreamsSheet
        visible={streamsSheetOpen}
        onClose={() => setStreamsSheetOpen(false)}
        onAdded={(name) => setToast(`Added income stream: ${name}`)}
      />

      <AddGigSheet
        visible={gigSheetOpen}
        onClose={() => setGigSheetOpen(false)}
        onSaved={(net) =>
          setToast(`Logged ${formatCurrency(net)} net delivery profit`)
        }
      />

      <RecurringExpensesSheet
        visible={recurringSheetOpen}
        onClose={() => setRecurringSheetOpen(false)}
        onChanged={(msg) => setToast(msg)}
      />

      <Snackbar
        visible={toast !== null}
        message={toast ?? ''}
        onDismiss={() => setToast(null)}
        tone="success"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  gigStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  gigStat: {
    flex: 1,
  },
  weeklyBars: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
  },
  barTrack: {
    height: 68,
    justifyContent: 'flex-end',
    width: '100%',
    alignItems: 'center',
  },
  barFill: {
    width: 16,
  },
  streamRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
