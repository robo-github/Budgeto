import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Plus, ShieldCheck, Sparkles, Target } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AmountText,
  ApiStatusBanner,
  Button,
  Card,
  EmptyState,
  GlassSurface,
  GoalCard,
  LuxuryCanvas,
  Snackbar,
} from '@/components';
import { GoalFormSheet } from '@/features/goals';
import {
  DEFAULT_INDIA_INFLATION_PERCENT,
  getIndiaCpiInflation,
  IndiaInflationResult,
} from '@/lib/api';
import {
  allocateSavingsAcrossGoals,
  calculateInflationAdjustedGoal,
  computeEmergencyFundTargetPaise,
  computeMonthBucketSummaries,
  getGoalTrackStatus,
} from '@/lib/calculations';
import {
  formatCurrency,
  formatDisplayDate,
  toISODateString,
  toMonthKey,
} from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function GoalsScreen() {
  const router = useRouter();
  const { colors, typography, spacing } = useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const buckets = useFinanceStore((s) => s.buckets);
  const incomes = useFinanceStore((s) => s.incomes);
  const expenses = useFinanceStore((s) => s.expenses);
  const bucketTransfers = useFinanceStore((s) => s.bucketTransfers);
  const loans = useFinanceStore((s) => s.loans);
  const goals = useFinanceStore((s) => s.goals);
  const goalContributions = useFinanceStore((s) => s.goalContributions);
  const syncEmergencyFundGoal = useFinanceStore((s) => s.syncEmergencyFundGoal);
  const applyPrioritySavingsToGoals = useFinanceStore(
    (s) => s.applyPrioritySavingsToGoals
  );

  const [formOpen, setFormOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [inflationLoading, setInflationLoading] = useState(true);
  const [inflationResult, setInflationResult] =
    useState<IndiaInflationResult | null>(null);

  const handleRefreshInflation = useCallback(async () => {
    setInflationLoading(true);
    try {
      const result = await getIndiaCpiInflation({ forceRefresh: true });
      setInflationResult(result);
    } finally {
      setInflationLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void getIndiaCpiInflation({ forceRefresh: false }).then((result) => {
      if (!active) return;
      setInflationResult(result);
      setInflationLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const now = useMemo(() => new Date(), []);
  const currentMonthKey = toMonthKey(toISODateString(now));

  const effectiveInflationPercent =
    inflationResult?.data.averageRatePercent ?? DEFAULT_INDIA_INFLATION_PERCENT;

  const emergencyTargetPaise = useMemo(
    () => computeEmergencyFundTargetPaise({ settings, loans }),
    [settings, loans]
  );

  const emergencyGoal = useMemo(
    () => goals.find((g) => g.isEmergencyFund),
    [goals]
  );

  const monthSavingsRemainingPaise = useMemo(() => {
    const summaries = computeMonthBucketSummaries({
      buckets,
      incomes,
      expenses,
      transfers: bucketTransfers,
      monthKey: currentMonthKey,
    });
    const savingsBucket = summaries.find((b) => b.type === 'savings');
    if (!savingsBucket) return 0;
    const allocatedThisMonthToGoals = goalContributions
      .filter((c) => c.type === 'add' && toMonthKey(c.date) === currentMonthKey)
      .reduce((sum, c) => sum + c.amountPaise, 0);
    return Math.max(0, savingsBucket.remainingPaise - allocatedThisMonthToGoals);
  }, [buckets, incomes, expenses, bucketTransfers, currentMonthKey, goalContributions]);

  const priorityPlan = useMemo(
    () =>
      allocateSavingsAcrossGoals({
        savingsPaise: monthSavingsRemainingPaise,
        goals,
        emergencyFundRuleEnabled: settings.emergencyFundRuleEnabled,
        emergencyTargetPaise,
      }),
    [
      monthSavingsRemainingPaise,
      goals,
      settings.emergencyFundRuleEnabled,
      emergencyTargetPaise,
    ]
  );

  const summary = useMemo(() => {
    if (goals.length === 0) {
      return {
        savedPaise: 0,
        targetPaise: emergencyTargetPaise,
        activeCount: 0,
        completedCount: 0,
      };
    }
    return {
      savedPaise: goals.reduce((sum, g) => sum + g.savedPaise, 0),
      targetPaise: goals.reduce((sum, g) => sum + g.targetPaise, 0),
      activeCount: goals.filter((g) => !g.isCompleted).length,
      completedCount: goals.filter((g) => g.isCompleted).length,
    };
  }, [goals, emergencyTargetPaise]);

  const progressPct =
    summary.targetPaise > 0
      ? Math.min(100, Math.round((summary.savedPaise / summary.targetPaise) * 100))
      : 0;

  const efDiffersFromRule =
    !emergencyGoal || emergencyGoal.targetPaise !== emergencyTargetPaise;

  return (
    <LuxuryCanvas>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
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
                    Goals
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.periwinkle, marginTop: 2 },
                    ]}
                  >
                    Priority buckets & inflation-aware targets
                  </Text>
                </View>

                <GlassSurface
                  tone="hero"
                  borderRadius={999}
                  contentStyle={styles.heroChipInner}
                >
                  <Target size={14} color={colors.periwinkle} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.white, marginLeft: 6 },
                    ]}
                  >
                    {progressPct}% funded
                  </Text>
                </GlassSurface>
              </View>

              <View style={styles.heroCenter}>
                <Text
                  style={[
                    typography.bodyMedium,
                    { color: 'rgba(255,255,255,0.76)' },
                  ]}
                >
                  Total saved across goals
                </Text>
                <AmountText
                  amountPaise={summary.savedPaise}
                  variant="display"
                  color={colors.white}
                  splitDecimals
                  animate
                  style={{ marginTop: 4 }}
                />
              </View>

              <GlassSurface
                tone="hero"
                borderRadius={20}
                style={{ marginTop: spacing.lg }}
                contentStyle={styles.heroGlassCardInner}
              >
                <View style={styles.heroStatCol}>
                  <Text
                    style={[
                      typography.caption,
                      { color: 'rgba(255,255,255,0.7)' },
                    ]}
                  >
                    TOTAL TARGET
                  </Text>
                  <AmountText
                    amountPaise={summary.targetPaise}
                    variant="heading"
                    color={colors.white}
                    compact
                    style={{ marginTop: 2 }}
                  />
                </View>
                <View style={[styles.heroStatCol, { alignItems: 'center' }]}>
                  <Text
                    style={[
                      typography.caption,
                      { color: 'rgba(255,255,255,0.7)' },
                    ]}
                  >
                    ACTIVE
                  </Text>
                  <Text
                    style={[
                      typography.heading,
                      { color: colors.white, marginTop: 2 },
                    ]}
                  >
                    {summary.activeCount}
                  </Text>
                </View>
                <View style={[styles.heroStatCol, { alignItems: 'flex-end' }]}>
                  <Text
                    style={[
                      typography.caption,
                      { color: 'rgba(255,255,255,0.7)' },
                    ]}
                  >
                    ACHIEVED
                  </Text>
                  <Text
                    style={[
                      typography.heading,
                      { color: colors.periwinkle, marginTop: 2 },
                    ]}
                  >
                    {summary.completedCount}
                  </Text>
                </View>
              </GlassSurface>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <View
          style={{
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.lg,
            gap: spacing.md,
          }}
        >
          <Button
            label="New Financial Goal"
            withArrowCircle
            leftIcon={<Plus size={18} color={colors.white} />}
            onPress={() => setFormOpen(true)}
          />

          {/* World Bank India CPI Inflation Banner */}
          <ApiStatusBanner
            loading={inflationLoading}
            status={inflationResult?.status}
            fetchedAtIso={inflationResult?.fetchedAtIso}
            headline={`India 10Y Avg CPI Inflation: ${effectiveInflationPercent.toFixed(
              2
            )}% p.a.`}
            subtitle={
              inflationResult?.isDefaultEstimate
                ? 'Using 6.00% default estimate while offline — edit any goal rate manually.'
                : `Source: World Bank (${inflationResult?.data.yearsCount ?? 10}y series up to ${
                    inflationResult?.data.latestYear ?? ''
                  }). Applied by default to inflation-enabled goals.`
            }
            onRefresh={() => void handleRefreshInflation()}
          />

          {/* 3-Month Emergency Fund Rule Card */}
          <Card glass>
            <View style={styles.featureRow}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.primarySoft },
                ]}
              >
                <ShieldCheck size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Text style={[typography.bodySemibold, { color: colors.text }]}>
                  3-Month Emergency Rule
                </Text>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.muted, marginTop: 2 },
                  ]}
                >
                  Recommended 3x buffer ({formatCurrency(emergencyTargetPaise)})
                  covers essential Needs and active EMIs.
                </Text>
              </View>
            </View>

            {efDiffersFromRule ? (
              <Button
                label={
                  emergencyGoal
                    ? `Sync Emergency Target to ${formatCurrency(emergencyTargetPaise)}`
                    : 'Create 3-Month Emergency Fund'
                }
                variant="secondary"
                onPress={async () => {
                  const synced = await syncEmergencyFundGoal();
                  setToast(`Emergency Fund set to ${formatCurrency(synced.targetPaise)}`);
                }}
                style={{ marginTop: spacing.md }}
              />
            ) : null}
          </Card>

          {/* Priority Auto-Funding from Monthly Savings */}
          {priorityPlan.allocations.length > 0 ? (
            <Card glass>
              <View style={styles.featureRow}>
                <View
                  style={[
                    styles.iconCircle,
                    { backgroundColor: colors.emisSoft },
                  ]}
                >
                  <Sparkles size={18} color={colors.emis} />
                </View>
                <View style={{ flex: 1, marginLeft: spacing.md }}>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    Unallocated Savings Available
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.muted, marginTop: 2 },
                    ]}
                  >
                    {formatCurrency(monthSavingsRemainingPaise)} ready to route in
                    priority order ({settings.emergencyFundRuleEnabled ? 'Emergency Fund first, ' : ''}
                    {priorityPlan.allocations.map((a) => a.goalName).join(' -> ')}).
                  </Text>
                </View>
              </View>

              <Button
                label={`Auto-fund ${formatCurrency(priorityPlan.totalAllocatedPaise)}`}
                variant="secondary"
                onPress={async () => {
                  const funded = await applyPrioritySavingsToGoals(
                    monthSavingsRemainingPaise
                  );
                  if (funded > 0) {
                    setToast(`Allocated ${formatCurrency(funded)} across priority goals`);
                  }
                }}
                style={{ marginTop: spacing.md }}
              />
            </Card>
          ) : null}

          {/* User Goals List */}
          {goals.length > 0 ? (
            goals.map((goal) => {
              const rate =
                goal.customInflationRatePercent ?? effectiveInflationPercent;
              const projection = calculateInflationAdjustedGoal({
                targetPaise: goal.targetPaise,
                savedPaise: goal.savedPaise,
                deadlineIso: goal.deadline,
                inflationEnabled: Boolean(goal.inflationEnabled),
                annualInflationPercent: rate,
                now,
              });
              const subtitle = goal.inflationEnabled
                ? `Est. ${formatCurrency(projection.futureTargetPaise)} by ${formatDisplayDate(
                    goal.deadline
                  )} (${rate.toFixed(1)}% CPI)`
                : `Due ${formatDisplayDate(goal.deadline)} • ${goal.priority.toUpperCase()} priority`;

              return (
                <GoalCard
                  key={goal.id}
                  name={goal.name}
                  icon={goal.icon}
                  savedPaise={goal.savedPaise}
                  targetPaise={
                    goal.inflationEnabled
                      ? projection.futureTargetPaise
                      : goal.targetPaise
                  }
                  status={getGoalTrackStatus(goal, now)}
                  subtitle={subtitle}
                  onPress={() =>
                    router.push({
                      pathname: '/goal/[id]',
                      params: { id: goal.id },
                    })
                  }
                />
              );
            })
          ) : (
            <Card glass>
              <EmptyState
                title="No goals created yet"
                description="Create your Emergency Fund or a custom goal above to track inflation-adjusted savings targets."
                actionLabel="Create First Goal"
                onAction={() => setFormOpen(true)}
              />
            </Card>
          )}
        </View>
      </ScrollView>

      <GoalFormSheet
        visible={formOpen}
        onClose={() => setFormOpen(false)}
        defaultInflationRatePercent={effectiveInflationPercent}
        onSaved={(name) => setToast(`Created goal: ${name}`)}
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
  heroChipInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  heroCenter: {
    alignItems: 'center',
    marginTop: 18,
  },
  heroGlassCardInner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  heroStatCol: {
    flex: 1,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
