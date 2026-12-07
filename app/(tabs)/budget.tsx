import { LinearGradient } from 'expo-linear-gradient';
import { Href, useRouter } from 'expo-router';
import {
  ArrowLeftRight,
  Bike,
  CreditCard,
  PiggyBank,
  Plus,
  Receipt,
  Repeat,
  TrendingUp,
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
  GlassBubbles,
  GlassSurface,
  IconBadge,
  LuxuryCanvas,
  SegmentedControl,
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

  const [chartView, setChartView] = useState<'bubbles' | 'donut'>('bubbles');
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
    <LuxuryCanvas>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 110 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Curved Cobalt-Midnight Header with Glassmorphic Bubbles */}
        <LinearGradient
          colors={[
            colors.heroDeepStart,
            colors.heroCobaltMid,
            colors.heroVioletEnd,
            '#181247',
          ]}
          locations={[0, 0.42, 0.78, 1]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={styles.heroHeader}
        >
          <SafeAreaView edges={['top']}>
            <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md }}>
              <View style={styles.headerTop}>
                <View>
                  <Text style={[typography.title, { color: colors.white }]}>
                    Budget
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.periwinkle, marginTop: 2 },
                    ]}
                  >
                    Smart Split • {needs}/{wants}/{savings}
                  </Text>
                </View>

                <GlassSurface
                  tone="hero"
                  borderRadius={999}
                  contentStyle={styles.allocatedPillInner}
                >
                  <Text
                    style={[
                      typography.caption,
                      { color: 'rgba(255,255,255,0.75)', marginRight: 6 },
                    ]}
                  >
                    Allocated
                  </Text>
                  <AmountText
                    amountPaise={totalAllocatedPaise}
                    variant="bodySemibold"
                    color={colors.white}
                    compact
                  />
                </GlassSurface>
              </View>

              <View style={{ marginTop: spacing.lg }}>
                {chartView === 'bubbles' ? (
                  <GlassBubbles
                    items={visibleBuckets.map((b) => {
                      const val =
                        totalAllocatedPaise > 0
                          ? b.allocatedPaise
                          : b.type === 'needs'
                          ? needs
                          : b.type === 'wants'
                          ? wants
                          : b.type === 'savings'
                          ? savings
                          : 1;
                      const pctBase =
                        totalAllocatedPaise > 0
                          ? totalAllocatedPaise
                          : needs + wants + savings;
                      const pct =
                        pctBase > 0 ? Math.round((val / pctBase) * 100) : 0;
                      return {
                        id: b.bucketId,
                        label: b.name.split(' ')[0] ?? b.name,
                        icon: b.icon,
                        value: val,
                        percentLabel: `${pct}%`,
                        onPress: () => router.push(`/bucket/${b.bucketId}`),
                      };
                    })}
                  />
                ) : (
                  <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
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
                  </View>
                )}
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Body */}
        <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.lg }}>
          <SegmentedControl<'bubbles' | 'donut'>
            value={chartView}
            onChange={setChartView}
            options={[
              { label: 'Glass Bubbles', value: 'bubbles' },
              { label: 'Donut Ring', value: 'donut' },
            ]}
          />

          <View style={[styles.actionsRow, { marginTop: spacing.md }]}>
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

          <View style={[styles.actionsRow, { marginTop: spacing.sm }]}>
            <Button
              label="Portfolio"
              variant="secondary"
              leftIcon={<PiggyBank size={16} color={colors.success} />}
              onPress={() => router.push('/portfolio' as Href)}
              style={{ flex: 1 }}
            />
            <Button
              label="Trading Journal"
              variant="secondary"
              leftIcon={<TrendingUp size={16} color={colors.trading} />}
              onPress={() => router.push('/trading?tab=journal')}
              style={{ flex: 1 }}
            />
          </View>

          {/* Visible Buckets */}
          <View style={{ marginTop: spacing.lg }}>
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

          {/* Gig / Delivery Profit & Weekly Chart */}
          {settings.enabledModules.gigWork ||
          gigSummary.entryCount > 0 ||
          incomeStreams.some((s) => s.active && s.type === 'gig') ? (
            <Card glass style={{ marginTop: spacing.md }}>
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
                      ? Math.max(
                          10,
                          Math.round((day.netPaise / maxWeeklyGigNet) * 64)
                        )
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
            <Card glass style={{ marginTop: spacing.lg }}>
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
                        <Text
                          style={[
                            typography.bodySemibold,
                            { color: colors.text },
                          ]}
                        >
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
        </View>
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
    </LuxuryCanvas>
  );
}

const styles = StyleSheet.create({
  heroHeader: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    paddingBottom: 22,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(151, 178, 255, 0.14)',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  allocatedPillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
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
