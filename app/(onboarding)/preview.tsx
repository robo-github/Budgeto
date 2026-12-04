import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AmountText,
  Button,
  Card,
  DonutChart,
  IconBadge,
  ToggleRow,
} from '@/components';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import { calculateSplit } from '@/lib/calculations';
import { formatCurrency } from '@/lib/formatters';
import { useAuthStore, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function OnboardingPreviewScreen() {
  const router = useRouter();
  const { colors, typography, spacing } = useAppTheme();

  const draft = useFinanceStore((s) => s.onboardingDraft);
  const updateDraft = useFinanceStore((s) => s.updateOnboardingDraft);
  const completeOnboarding = useFinanceStore((s) => s.completeOnboarding);
  const isBusy = useFinanceStore((s) => s.isBusy);

  const [recordInitial, setRecordInitial] = useState(draft.recordInitialIncome);

  const split = useMemo(
    () => calculateSplit(draft.monthlyIncomePaise, draft.splitRatio),
    [draft.monthlyIncomePaise, draft.splitRatio]
  );

  const formattedIncome = formatCurrency(draft.monthlyIncomePaise);

  const handleFinish = async () => {
    updateDraft({ recordInitialIncome: recordInitial });
    await completeOnboarding();
    if (useAuthStore.getState().token) {
      await useAuthStore.getState().pushLocalToCloud();
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.replace('/(tabs)');
  };

  const rows = [
    {
      id: 'needs',
      name: 'Needs',
      percent: draft.splitRatio.needs,
      amountPaise: split.needsPaise,
      color: colors.needs,
      icon: 'home',
    },
    {
      id: 'wants',
      name: 'Wants',
      percent: draft.splitRatio.wants,
      amountPaise: split.wantsPaise,
      color: colors.wants,
      icon: 'sparkles',
    },
    {
      id: 'savings',
      name: 'Savings & Investing',
      percent: draft.splitRatio.savings,
      amountPaise: split.savingsPaise,
      color: colors.savings,
      icon: 'piggy-bank',
    },
  ];

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <OnboardingHeader step={4} totalSteps={4} />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.md,
          paddingBottom: spacing.xl,
          justifyContent: 'space-between',
        }}
      >
        <View>
          <Text style={[typography.title, { color: colors.text }]}>
            Your {formattedIncome} will be split like this
          </Text>
          <Text
            style={[
              typography.body,
              { color: colors.muted, marginTop: spacing.xs },
            ]}
          >
            You can always adjust your ratio later in Settings.
          </Text>

          <Card style={{ marginTop: spacing.xl, alignItems: 'center' }}>
            <DonutChart
              size={200}
              strokeWidth={24}
              slices={rows.map((r) => ({
                id: r.id,
                label: r.name,
                value: r.amountPaise,
                color: r.color,
              }))}
              centerTitle={formattedIncome}
              centerSubtitle="Monthly split"
            />
          </Card>

          <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
            {rows.map((row) => (
              <View key={row.id} style={styles.splitRow}>
                <IconBadge icon={row.icon} color={row.color} size={42} />
                <View style={{ flex: 1, marginLeft: spacing.md }}>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    {row.name}
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    {row.percent}% of income
                  </Text>
                </View>
                <AmountText
                  amountPaise={row.amountPaise}
                  variant="heading"
                  color={row.color}
                />
              </View>
            ))}
          </Card>

          <Card style={{ marginTop: spacing.lg }}>
            <ToggleRow
              title="Add this as this month’s income"
              subtitle="Starts your month with your buckets funded right away"
              value={recordInitial}
              onValueChange={setRecordInitial}
            />
          </Card>
        </View>

        <View style={{ marginTop: spacing.xl }}>
          <Button
            label="Looks good"
            fullWidth
            loading={isBusy}
            onPress={handleFinish}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});

