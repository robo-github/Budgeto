import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { CheckCircle2, Sparkles } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Slider } from '@/components';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import { rebalanceCustomRatio, suggestSmartRatio } from '@/lib/calculations';
import { BUDGET_PRESETS } from '@/lib/constants';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { SplitRatio } from '@/types';

type MethodSelection = '50-30-20' | '60-20-20' | '70-20-10' | 'custom';

function detectMethod(ratio: SplitRatio): MethodSelection {
  for (const preset of BUDGET_PRESETS) {
    if (
      preset.ratio.needs === ratio.needs &&
      preset.ratio.wants === ratio.wants &&
      preset.ratio.savings === ratio.savings
    ) {
      return preset.id;
    }
  }
  return 'custom';
}

export default function OnboardingMethodScreen() {
  const router = useRouter();
  const { colors, typography, tabularNums, spacing, radii } = useAppTheme();

  const draft = useFinanceStore((s) => s.onboardingDraft);
  const updateDraft = useFinanceStore((s) => s.updateOnboardingDraft);

  const [ratio, setRatio] = useState<SplitRatio>(draft.splitRatio);
  const [method, setMethod] = useState<MethodSelection>(() =>
    detectMethod(draft.splitRatio)
  );

  const fixedTotalPaise = useMemo(
    () =>
      draft.fixedExpenses.reduce((sum, e) => sum + e.amountPaise, 0) +
      draft.onboardingLoans.reduce((sum, l) => sum + l.emiPaise, 0),
    [draft.fixedExpenses, draft.onboardingLoans]
  );

  const smartSuggestion = useMemo(
    () =>
      suggestSmartRatio(
        draft.monthlyIncomePaise,
        fixedTotalPaise,
        draft.cashOnHandPaise
      ),
    [draft.monthlyIncomePaise, fixedTotalPaise, draft.cashOnHandPaise]
  );

  const selectPreset = (presetId: '50-30-20' | '60-20-20' | '70-20-10', nextRatio: SplitRatio) => {
    void Haptics.selectionAsync();
    setMethod(presetId);
    setRatio(nextRatio);
  };

  const applySmartSuggestion = () => {
    if (!smartSuggestion) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setRatio(smartSuggestion.ratio);
    setMethod(detectMethod(smartSuggestion.ratio));
  };

  const handleSliderChange = (key: keyof SplitRatio, nextValue: number) => {
    setMethod('custom');
    setRatio((prev) => rebalanceCustomRatio(prev, key, nextValue));
  };

  const handleContinue = () => {
    updateDraft({ splitRatio: ratio });
    router.push('/(onboarding)/preview');
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <OnboardingHeader step={3} totalSteps={4} />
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
            Choose your budget method
          </Text>
          <Text
            style={[
              typography.body,
              { color: colors.muted, marginTop: spacing.xs },
            ]}
          >
            Pick a preset or customize your Needs / Wants / Savings split.
          </Text>

          {smartSuggestion ? (
            <Card
              style={{
                marginTop: spacing.lg,
                backgroundColor: colors.primarySoft,
                borderColor: colors.primary,
                borderWidth: 1,
              }}
            >
              <View style={styles.smartHeader}>
                <Sparkles size={18} color={colors.primary} />
                <Text
                  style={[
                    typography.bodySemibold,
                    { color: colors.primary, marginLeft: 8 },
                  ]}
                >
                  Smart suggestion: {smartSuggestion.ratio.needs}/
                  {smartSuggestion.ratio.wants}/{smartSuggestion.ratio.savings}
                </Text>
              </View>
              <Text
                style={[
                  typography.body,
                  { color: colors.text, marginTop: spacing.xs },
                ]}
              >
                {smartSuggestion.reason}
              </Text>
              <View style={{ marginTop: spacing.md }}>
                <Button
                  label={`Use ${smartSuggestion.ratio.needs}/${smartSuggestion.ratio.wants}/${smartSuggestion.ratio.savings} split`}
                  variant="secondary"
                  onPress={applySmartSuggestion}
                />
              </View>
            </Card>
          ) : null}

          <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
            {BUDGET_PRESETS.map((preset) => {
              const selected = method === preset.id;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => selectPreset(preset.id, preset.ratio)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                >
                  <Card
                    style={{
                      borderWidth: 2,
                      borderColor: selected ? colors.primary : colors.border,
                    }}
                  >
                    <View style={styles.presetRow}>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            typography.heading,
                            tabularNums,
                            { color: colors.text },
                          ]}
                        >
                          {preset.label}
                        </Text>
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.muted, marginTop: 2 },
                          ]}
                        >
                          {preset.description}
                        </Text>
                      </View>
                      {selected ? (
                        <CheckCircle2 size={22} color={colors.primary} />
                      ) : null}
                    </View>
                  </Card>
                </Pressable>
              );
            })}

            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                setMethod('custom');
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: method === 'custom' }}
            >
              <Card
                style={{
                  borderWidth: 2,
                  borderColor: method === 'custom' ? colors.primary : colors.border,
                }}
              >
                <View style={styles.presetRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.heading, { color: colors.text }]}>
                      Custom split
                    </Text>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.muted, marginTop: 2 },
                      ]}
                    >
                      Adjust sliders — percentages always total 100%
                    </Text>
                  </View>
                  {method === 'custom' ? (
                    <CheckCircle2 size={22} color={colors.primary} />
                  ) : null}
                </View>

                {method === 'custom' ? (
                  <View style={{ marginTop: spacing.lg }}>
                    <Slider
                      label="Needs"
                      value={ratio.needs}
                      color={colors.needs}
                      onChange={(val) => handleSliderChange('needs', val)}
                    />
                    <Slider
                      label="Wants"
                      value={ratio.wants}
                      color={colors.wants}
                      onChange={(val) => handleSliderChange('wants', val)}
                    />
                    <Slider
                      label="Savings & Investing"
                      value={ratio.savings}
                      color={colors.savings}
                      onChange={(val) => handleSliderChange('savings', val)}
                    />
                    <View
                      style={[
                        styles.totalBadge,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderRadius: radii.chip,
                          padding: spacing.sm,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          typography.caption,
                          tabularNums,
                          { color: colors.text },
                        ]}
                      >
                        Total: {ratio.needs + ratio.wants + ratio.savings}%
                      </Text>
                    </View>
                  </View>
                ) : null}
              </Card>
            </Pressable>
          </View>
        </View>

        <View style={{ marginTop: spacing.xl }}>
          <Button label="Preview split" fullWidth onPress={handleContinue} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  smartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalBadge: {
    alignItems: 'center',
  },
});

