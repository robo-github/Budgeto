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
import { calculateSmartSplit } from '@/lib/calculations';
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

  const cashOnHandPaise = Math.max(0, draft.cashOnHandPaise ?? 0);
  const monthlyIncomePaise = Math.max(0, draft.monthlyIncomePaise ?? 0);
  const fixedNeedsPaise = useMemo(
    () => draft.fixedExpenses.reduce((sum, e) => sum + e.amountPaise, 0),
    [draft.fixedExpenses]
  );
  const emiTotalPaise = useMemo(
    () => draft.onboardingLoans.reduce((sum, l) => sum + l.emiPaise, 0),
    [draft.onboardingLoans]
  );

  const totalPreviewFundsPaise =
    cashOnHandPaise + (recordInitial ? monthlyIncomePaise : 0) ||
    monthlyIncomePaise;

  const split = useMemo(
    () =>
      calculateSmartSplit({
        amountPaise: totalPreviewFundsPaise,
        ratio: draft.splitRatio,
        emisDueRemainingPaise: emiTotalPaise,
        needsTargetRemainingPaise: fixedNeedsPaise,
      }),
    [totalPreviewFundsPaise, draft.splitRatio, emiTotalPaise, fixedNeedsPaise]
  );

  const formattedTotalFunds = formatCurrency(totalPreviewFundsPaise);
  const emisShortfallPaise = Math.max(0, emiTotalPaise - split.emisPaise);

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
    ...(emiTotalPaise > 0
      ? [
          {
            id: 'emis',
            name: 'EMIs & Loans (Protected 1st)',
            subtitle:
              emisShortfallPaise > 0
                ? `${formatCurrency(emisShortfallPaise)} still needed from extra savings/income`
                : 'Fully covered before Needs/Wants',
            amountPaise: split.emisPaise,
            color: colors.emis,
            icon: 'credit-card',
          },
        ]
      : []),
    {
      id: 'needs',
      name: 'Needs',
      subtitle:
        emiTotalPaise > 0 || fixedNeedsPaise > 0
          ? 'Essentials + ratio share'
          : `${draft.splitRatio.needs}% of funds`,
      amountPaise: split.needsPaise,
      color: colors.needs,
      icon: 'home',
    },
    {
      id: 'wants',
      name: 'Wants',
      subtitle: `${draft.splitRatio.wants}% ratio share of remaining`,
      amountPaise: split.wantsPaise,
      color: colors.wants,
      icon: 'sparkles',
    },
    {
      id: 'savings',
      name: 'Savings & Investing',
      subtitle: `${draft.splitRatio.savings}% ratio share of remaining`,
      amountPaise: split.savingsPaise,
      color: colors.savings,
      icon: 'piggy-bank',
    },
  ];

  const nonZeroSlices = rows.filter((r) => r.amountPaise > 0);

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
            Your {formattedTotalFunds} will be split like this
          </Text>
          <Text
            style={[
              typography.body,
              { color: colors.muted, marginTop: spacing.xs },
            ]}
          >
            {cashOnHandPaise > 0
              ? `Includes ${formatCurrency(cashOnHandPaise)} money/savings on hand${
                  recordInitial ? ` + ${formatCurrency(monthlyIncomePaise)} income` : ''
                }.`
              : 'EMIs & fixed bills are reserved first; remaining funds follow your ratio.'}
          </Text>

          {emisShortfallPaise > 0 ? (
            <Card
              style={{
                marginTop: spacing.md,
                backgroundColor: colors.warningSoft,
                borderColor: colors.warning,
                borderWidth: 1,
              }}
            >
              <Text style={[typography.bodySemibold, { color: colors.text }]}>
                EMIs exceed current funds by {formatCurrency(emisShortfallPaise)}
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 4 },
                ]}
              >
                All {formattedTotalFunds} goes straight to EMIs first. Add your
                savings/salary buffer in Starting Money on Step 1 or via Add Money
                on Home anytime to cover the rest.
              </Text>
            </Card>
          ) : null}

          <Card style={{ marginTop: spacing.lg, alignItems: 'center' }}>
            <DonutChart
              size={200}
              strokeWidth={24}
              slices={(nonZeroSlices.length > 0 ? nonZeroSlices : rows).map((r) => ({
                id: r.id,
                label: r.name,
                value: r.amountPaise,
                color: r.color,
              }))}
              centerTitle={formattedTotalFunds}
              centerSubtitle="Smart split"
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
                    {row.subtitle}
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
              subtitle="Turn off if your income changes weekly and you want to log inflows one by one"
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
