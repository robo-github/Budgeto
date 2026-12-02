import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Edit3,
  ShieldCheck,
  Trash2,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  AmountText,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  EmptyState,
  LuxuryCanvas,
  ProgressRing,
  Snackbar,
  ToggleRow,
} from '@/components';
import { ContributeGoalSheet, GoalFormSheet } from '@/features/goals';
import {
  API_DISCLAIMER,
  DEFAULT_INDIA_INFLATION_PERCENT,
  getIndiaCpiInflation,
  IndiaInflationResult,
} from '@/lib/api';
import {
  calculateInflationAdjustedGoal,
  computeEmergencyFundTargetPaise,
  getGoalTrackStatus,
} from '@/lib/calculations';
import { formatCurrency, formatDisplayDate } from '@/lib/formatters';
import { AppIcon } from '@/lib/icons';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function GoalDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, typography, spacing, radii, minTouchTarget } = useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const loans = useFinanceStore((s) => s.loans);
  const goals = useFinanceStore((s) => s.goals);
  const goalContributions = useFinanceStore((s) => s.goalContributions);
  const upsertGoal = useFinanceStore((s) => s.upsertGoal);
  const deleteGoal = useFinanceStore((s) => s.deleteGoal);
  const syncEmergencyFundGoal = useFinanceStore((s) => s.syncEmergencyFundGoal);

  const [editOpen, setEditOpen] = useState(false);
  const [contributeMode, setContributeMode] = useState<'add' | 'withdraw' | null>(
    null
  );
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [inflationMeta, setInflationMeta] =
    useState<IndiaInflationResult | null>(null);

  const goal = useMemo(() => {
    if (id === 'emergency-fund') {
      return goals.find((g) => g.isEmergencyFund);
    }
    return goals.find((g) => g.id === id);
  }, [goals, id]);

  useEffect(() => {
    let active = true;
    void getIndiaCpiInflation().then((res) => {
      if (active) setInflationMeta(res);
    });
    return () => {
      active = false;
    };
  }, []);

  const now = useMemo(() => new Date(), []);
  const defaultCpiRate =
    inflationMeta?.data.averageRatePercent ?? DEFAULT_INDIA_INFLATION_PERCENT;

  const [rateDraft, setRateDraft] = useState<string | null>(null);

  const contributions = useMemo(() => {
    if (!goal) return [];
    return goalContributions
      .filter((c) => c.goalId === goal.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [goalContributions, goal]);

  if (!goal) {
    const recommendedEf = computeEmergencyFundTargetPaise({ settings, loans });
    return (
      <LuxuryCanvas>
        <Stack.Screen
          options={{
            title: id === 'emergency-fund' ? 'Emergency Fund' : 'Goal',
            headerStyle: { backgroundColor: colors.heroDeepStart },
            headerTintColor: colors.white,
          }}
        />
        <ScrollView
          contentContainerStyle={{
            padding: spacing.xl,
            gap: spacing.md,
          }}
        >
          <Card glass>
            {id === 'emergency-fund' ? (
              <View style={{ gap: spacing.md }}>
                <View style={styles.rowCenter}>
                  <ShieldCheck size={28} color={colors.success} />
                  <Text
                    style={[
                      typography.title,
                      { color: colors.text, marginLeft: spacing.sm },
                    ]}
                  >
                    3-Month Safety Buffer
                  </Text>
                </View>
                <Text style={[typography.body, { color: colors.muted }]}>
                  Based on your monthly essentials and active EMIs, your
                  recommended 3-month Emergency Fund target is{' '}
                  {formatCurrency(recommendedEf)}.
                </Text>
                <Button
                  label={`Create Emergency Fund (${formatCurrency(recommendedEf)})`}
                  withArrowCircle
                  onPress={async () => {
                    const created = await syncEmergencyFundGoal();
                    router.replace({
                      pathname: '/goal/[id]',
                      params: { id: created.id },
                    });
                  }}
                />
              </View>
            ) : (
              <EmptyState
                title="Goal not found"
                description="This goal may have been deleted."
                actionLabel="Back to Goals"
                onAction={() => router.back()}
              />
            )}
          </Card>
        </ScrollView>
      </LuxuryCanvas>
    );
  }

  const displayedRateText =
    rateDraft ?? String(goal.customInflationRatePercent ?? defaultCpiRate);
  const parsedRate = Number.parseFloat(displayedRateText);
  const activeRate =
    Number.isFinite(parsedRate) && parsedRate >= 0
      ? Math.min(50, parsedRate)
      : defaultCpiRate;

  const projection = calculateInflationAdjustedGoal({
    targetPaise: goal.targetPaise,
    savedPaise: goal.savedPaise,
    deadlineIso: goal.deadline,
    inflationEnabled: Boolean(goal.inflationEnabled),
    annualInflationPercent: activeRate,
    now,
  });

  const effectiveTarget = goal.inflationEnabled
    ? projection.futureTargetPaise
    : goal.targetPaise;
  const progressRatio =
    effectiveTarget > 0 ? Math.min(1, goal.savedPaise / effectiveTarget) : 0;
  const pct = Math.round(progressRatio * 100);
  const trackStatus = getGoalTrackStatus(goal, now);
  const isDone = trackStatus === 'completed' || goal.savedPaise >= effectiveTarget;

  const handleToggleInflation = async (enabled: boolean) => {
    await upsertGoal({
      ...goal,
      inflationEnabled: enabled,
      customInflationRatePercent: activeRate,
    });
  };

  const handleApplyManualRate = async (nextRate: number) => {
    const clamped = Math.round(Math.max(0, Math.min(30, nextRate)) * 100) / 100;
    setRateDraft(null);
    await upsertGoal({
      ...goal,
      customInflationRatePercent: clamped,
    });
  };

  return (
    <LuxuryCanvas>
      <Stack.Screen
        options={{
          title: goal.name,
          headerStyle: { backgroundColor: colors.heroDeepStart },
          headerTintColor: colors.white,
        }}
      />

      <ScrollView
        contentContainerStyle={{
          padding: spacing.xl,
          paddingBottom: 60,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Main Ring & Progress Hero */}
        <Card glass>
          <View style={styles.heroCardTop}>
            <ProgressRing
              progress={progressRatio}
              size={112}
              strokeWidth={9}
              color={isDone ? colors.success : colors.primary}
              centerContent={
                <View style={{ alignItems: 'center' }}>
                  <AppIcon
                    name={goal.icon}
                    size={24}
                    color={isDone ? colors.success : colors.periwinkle}
                  />
                  <Text
                    style={[
                      typography.bodySemibold,
                      { color: colors.text, marginTop: 4 },
                    ]}
                  >
                    {pct}%
                  </Text>
                </View>
              }
            />

            <View style={{ flex: 1, marginLeft: spacing.lg }}>
              <View style={styles.chipRow}>
                <Chip
                  label={
                    isDone
                      ? 'Achieved'
                      : trackStatus === 'ahead'
                      ? 'Ahead'
                      : trackStatus === 'on_track'
                      ? 'On track'
                      : 'Behind pace'
                  }
                  selected
                  accentColor={
                    isDone
                      ? colors.success
                      : trackStatus === 'behind'
                      ? colors.warning
                      : colors.primary
                  }
                />
                <Chip label={`${goal.priority.toUpperCase()}`} />
              </View>

              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: spacing.md },
                ]}
              >
                Saved so far
              </Text>
              <AmountText
                amountPaise={goal.savedPaise}
                variant="title"
                splitDecimals
                color={colors.text}
              />
              <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                of {formatCurrency(effectiveTarget)} • Due{' '}
                {formatDisplayDate(goal.deadline)}
              </Text>
            </View>
          </View>

          {isDone ? (
            <View
              style={[
                styles.celebrateBanner,
                {
                  backgroundColor: colors.successSoft,
                  borderRadius: radii.chip,
                  marginTop: spacing.lg,
                  padding: spacing.md,
                },
              ]}
            >
              <Award size={20} color={colors.success} />
              <Text
                style={[
                  typography.bodySemibold,
                  { color: colors.success, marginLeft: spacing.sm, flex: 1 },
                ]}
              >
                Milestone achieved! This goal is 100% funded.
              </Text>
            </View>
          ) : null}

          <View style={[styles.actionRow, { marginTop: spacing.lg }]}>
            <Button
              label="Add Savings"
              variant="primary"
              leftIcon={<ArrowDownLeft size={16} color={colors.white} />}
              onPress={() => setContributeMode('add')}
              style={{ flex: 1 }}
            />
            <Button
              label="Withdraw"
              variant="secondary"
              disabled={goal.savedPaise <= 0}
              leftIcon={<ArrowUpRight size={16} color={colors.primary} />}
              onPress={() => setContributeMode('withdraw')}
              style={{ flex: 1 }}
            />
          </View>

          <View style={[styles.actionRow, { marginTop: spacing.sm }]}>
            <Button
              label="Edit Goal"
              variant="ghost"
              leftIcon={<Edit3 size={16} color={colors.text} />}
              onPress={() => setEditOpen(true)}
              style={{ flex: 1 }}
            />
            <Button
              label="Delete"
              variant="ghost"
              leftIcon={<Trash2 size={16} color={colors.danger} />}
              onPress={() => setDeleteDialogOpen(true)}
              style={{ flex: 1 }}
            />
          </View>
        </Card>

        {/* Inflation-Adjusted Target Card */}
        <Card glass>
          <ToggleRow
            title="Inflation-adjusted target"
            subtitle="Estimate real cost on deadline using CPI inflation"
            value={Boolean(goal.inflationEnabled)}
            onValueChange={(v) => void handleToggleInflation(v)}
          />

          <View
            style={[
              styles.metricsGrid,
              {
                marginTop: spacing.lg,
                paddingTop: spacing.md,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              },
            ]}
          >
            <View style={styles.metricCol}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Target Today
              </Text>
              <AmountText
                amountPaise={projection.targetTodayPaise}
                variant="heading"
                color={colors.text}
                style={{ marginTop: 2 }}
              />
            </View>

            <View style={[styles.metricCol, { alignItems: 'flex-end' }]}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Est. Cost on Deadline
              </Text>
              <AmountText
                amountPaise={projection.futureTargetPaise}
                variant="heading"
                color={goal.inflationEnabled ? colors.periwinkle : colors.text}
                style={{ marginTop: 2 }}
              />
            </View>
          </View>

          <View style={[styles.metricsGrid, { marginTop: spacing.md }]}>
            <View style={styles.metricCol}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Required Monthly Saving
              </Text>
              <AmountText
                amountPaise={projection.adjustedMonthlySavingPaise}
                variant="heading"
                color={colors.primary}
                style={{ marginTop: 2 }}
              />
            </View>
            <View style={[styles.metricCol, { alignItems: 'flex-end' }]}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Horizon
              </Text>
              <Text
                style={[
                  typography.bodySemibold,
                  { color: colors.text, marginTop: 4 },
                ]}
              >
                {projection.monthsRemaining} mo ({projection.yearsRemaining} yr)
              </Text>
            </View>
          </View>

          {goal.inflationEnabled ? (
            <View style={{ marginTop: spacing.lg }}>
              <View style={styles.rateHeader}>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Annual inflation rate (% p.a.)
                </Text>
                <Pressable onPress={() => void handleApplyManualRate(defaultCpiRate)}>
                  <Text style={[typography.caption, { color: colors.primary }]}>
                    Use CPI avg ({defaultCpiRate.toFixed(2)}%)
                  </Text>
                </Pressable>
              </View>

              <View style={[styles.stepperRow, { marginTop: spacing.xs }]}>
                <Pressable
                  onPress={() => void handleApplyManualRate(activeRate - 0.5)}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease inflation rate"
                  style={[
                    styles.stepBtn,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      borderRadius: radii.chip,
                      minWidth: minTouchTarget,
                      minHeight: minTouchTarget,
                    },
                  ]}
                >
                  <Text style={[typography.heading, { color: colors.text }]}>
                    −
                  </Text>
                </Pressable>

                <TextInput
                  value={displayedRateText}
                  onChangeText={(txt) =>
                    setRateDraft(txt.replace(/[^0-9.]/g, ''))
                  }
                  onEndEditing={() =>
                    void handleApplyManualRate(
                      Number.isFinite(parsedRate) ? parsedRate : defaultCpiRate
                    )
                  }
                  keyboardType="decimal-pad"
                  style={[
                    styles.rateInput,
                    typography.heading,
                    {
                      color: colors.text,
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      borderRadius: radii.chip,
                    },
                  ]}
                />

                <Pressable
                  onPress={() => void handleApplyManualRate(activeRate + 0.5)}
                  accessibilityRole="button"
                  accessibilityLabel="Increase inflation rate"
                  style={[
                    styles.stepBtn,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      borderRadius: radii.chip,
                      minWidth: minTouchTarget,
                      minHeight: minTouchTarget,
                    },
                  ]}
                >
                  <Text style={[typography.heading, { color: colors.text }]}>
                    +
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <Text
            style={[
              typography.caption,
              { color: colors.muted, marginTop: spacing.md, fontSize: 11 },
            ]}
          >
            {inflationMeta?.isDefaultEstimate
              ? `Using ${DEFAULT_INDIA_INFLATION_PERCENT}% default estimate`
              : `As of ${
                  inflationMeta
                    ? formatDisplayDate(inflationMeta.fetchedAtIso.slice(0, 10))
                    : 'today'
                } (${defaultCpiRate.toFixed(2)}% World Bank 10Y India CPI)`}{' '}
            • {API_DISCLAIMER}
          </Text>
        </Card>

        {/* Contribution History */}
        <Card glass>
          <Text style={[typography.heading, { color: colors.text }]}>
            Contribution History
          </Text>

          {contributions.length > 0 ? (
            <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
              {contributions.map((entry) => {
                const isAdd = entry.type === 'add';
                return (
                  <View
                    key={entry.id}
                    style={[
                      styles.historyRow,
                      { borderBottomColor: colors.border },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[typography.bodySemibold, { color: colors.text }]}
                      >
                        {entry.note ??
                          (isAdd ? 'Savings added' : 'Savings withdrawn')}
                      </Text>
                      <Text style={[typography.caption, { color: colors.muted }]}>
                        {formatDisplayDate(entry.date)}
                      </Text>
                    </View>
                    <AmountText
                      amountPaise={isAdd ? entry.amountPaise : -entry.amountPaise}
                      showPlusSign
                      variant="bodySemibold"
                      color={isAdd ? colors.success : colors.warning}
                    />
                  </View>
                );
              })}
            </View>
          ) : (
            <Text
              style={[
                typography.body,
                { color: colors.muted, marginTop: spacing.sm },
              ]}
            >
              No contributions recorded yet. Tap Add Savings above to start.
            </Text>
          )}
        </Card>
      </ScrollView>

      <GoalFormSheet
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        editingGoal={goal}
        defaultInflationRatePercent={defaultCpiRate}
        onSaved={(name) => setToast(`Updated ${name}`)}
      />

      <ContributeGoalSheet
        visible={contributeMode !== null}
        onClose={() => setContributeMode(null)}
        goal={goal}
        initialMode={contributeMode ?? 'add'}
        onCompleted={(msg) => setToast(msg)}
      />

      <ConfirmDialog
        visible={deleteDialogOpen}
        title={`Delete ${goal.name}?`}
        message="This will remove the goal and its contribution log from this device."
        confirmLabel="Delete Goal"
        destructive
        onCancel={() => setDeleteDialogOpen(false)}
        onConfirm={async () => {
          setDeleteDialogOpen(false);
          await deleteGoal(goal.id);
          router.back();
        }}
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
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  celebrateBanner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  metricCol: {
    flex: 1,
  },
  rateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateInput: {
    flex: 1,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    textAlign: 'center',
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
});
