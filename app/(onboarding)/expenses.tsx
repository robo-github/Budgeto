import { useRouter } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AmountText, Button, Card, IconBadge } from '@/components';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import { calculateNeedsPercentage } from '@/lib/calculations';
import {
  formatIndianIntegerString,
  paiseToRupees,
  parseRupeeInputToPaise,
} from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { FixedExpenseItem } from '@/types';

export default function OnboardingExpensesScreen() {
  const router = useRouter();
  const { colors, typography, tabularNums, spacing, radii, minTouchTarget } =
    useAppTheme();

  const draft = useFinanceStore((s) => s.onboardingDraft);
  const updateDraft = useFinanceStore((s) => s.updateOnboardingDraft);

  const [items, setItems] = useState<FixedExpenseItem[]>(draft.fixedExpenses);
  const [customLabel, setCustomLabel] = useState('');
  const [customAmount, setCustomAmount] = useState('');

  const totalFixedPaise = useMemo(
    () => items.reduce((sum, item) => sum + item.amountPaise, 0),
    [items]
  );

  const needsPercent = calculateNeedsPercentage(
    draft.monthlyIncomePaise,
    totalFixedPaise
  );

  const statusTone =
    needsPercent > 75
      ? colors.danger
      : needsPercent > 50
      ? colors.warning
      : colors.success;
  const statusBg =
    needsPercent > 75
      ? colors.dangerSoft
      : needsPercent > 50
      ? colors.warningSoft
      : colors.successSoft;

  const updateItemAmount = (id: string, text: string) => {
    const cleaned = text.replace(/[^0-9.]/g, '');
    const paise = parseRupeeInputToPaise(cleaned, { allowZero: true }) ?? 0;
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, amountPaise: paise } : item
      )
    );
  };

  const addCustomItem = () => {
    const trimmed = customLabel.trim();
    const paise = parseRupeeInputToPaise(customAmount) ?? 0;
    if (!trimmed || paise <= 0) return;

    setItems((prev) => [
      ...prev,
      {
        id: `fixed-custom-${Date.now()}`,
        name: trimmed,
        amountPaise: paise,
        icon: 'wallet',
      },
    ]);
    setCustomLabel('');
    setCustomAmount('');
  };

  const removeCustomItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleContinue = () => {
    updateDraft({ fixedExpenses: items });
    router.push('/(onboarding)/method');
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <OnboardingHeader step={2} totalSteps={4} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: spacing.xl,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[typography.title, { color: colors.text }]}>
            Fixed monthly essentials
          </Text>
          <Text
            style={[
              typography.body,
              { color: colors.muted, marginTop: spacing.xs },
            ]}
          >
            Enter recurring essentials (leave 0 if not applicable). We’ll check
            how much of your income goes to Needs.
          </Text>

          {/* Live Needs % indicator */}
          <View
            style={[
              styles.indicatorCard,
              {
                marginTop: spacing.lg,
                backgroundColor: statusBg,
                borderRadius: radii.card,
                padding: spacing.lg,
              },
            ]}
            accessibilityLiveRegion="polite"
          >
            <View style={styles.indicatorRow}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.bodySemibold, { color: statusTone }]}>
                  Needs are {needsPercent}% of your income
                </Text>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.text, marginTop: 2 },
                  ]}
                >
                  Total fixed needs:{' '}
                  <AmountText
                    amountPaise={totalFixedPaise}
                    variant="caption"
                    color={colors.text}
                  />{' '}
                  of{' '}
                  <AmountText
                    amountPaise={draft.monthlyIncomePaise}
                    variant="caption"
                    color={colors.text}
                  />
                </Text>
              </View>
            </View>
          </View>

          <Card style={{ marginTop: spacing.lg, gap: spacing.md }}>
            {items.map((item) => {
              const rupees = Math.round(paiseToRupees(item.amountPaise));
              const display =
                rupees > 0 ? formatIndianIntegerString(String(rupees)) : '';
              const isCustom = item.id.startsWith('fixed-custom-');

              return (
                <View key={item.id} style={styles.expenseRow}>
                  <IconBadge icon={item.icon} color={colors.needs} size={40} />
                  <Text
                    style={[
                      typography.bodyMedium,
                      { color: colors.text, flex: 1, marginLeft: spacing.md },
                    ]}
                    numberOfLines={1}
                  >
                    {item.name}
                  </Text>
                  <View
                    style={[
                      styles.amountBox,
                      {
                        backgroundColor: colors.surfaceElevated,
                        borderRadius: radii.chip,
                        borderColor: colors.border,
                        borderWidth: 1,
                      },
                    ]}
                  >
                    <Text style={[typography.bodyMedium, { color: colors.muted }]}>
                      ₹
                    </Text>
                    <TextInput
                      value={display}
                      onChangeText={(text) => updateItemAmount(item.id, text)}
                      keyboardType="number-pad"
                      placeholder="0"
                      placeholderTextColor={colors.muted}
                      accessibilityLabel={`${item.name} monthly amount`}
                      style={[
                        typography.bodySemibold,
                        tabularNums,
                        styles.smallInput,
                        { color: colors.text },
                      ]}
                    />
                  </View>
                  {isCustom ? (
                    <Pressable
                      onPress={() => removeCustomItem(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${item.name}`}
                      style={{
                        minWidth: minTouchTarget - 8,
                        minHeight: minTouchTarget - 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginLeft: 4,
                      }}
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </Card>

          {/* Add custom fixed expense */}
          <Card style={{ marginTop: spacing.lg }}>
            <Text
              style={[
                typography.bodySemibold,
                { color: colors.text, marginBottom: spacing.sm },
              ]}
            >
              Add custom fixed expense
            </Text>
            <View style={styles.customRow}>
              <TextInput
                value={customLabel}
                onChangeText={setCustomLabel}
                placeholder="e.g. Tuition"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Custom expense name"
                style={[
                  typography.body,
                  styles.customNameInput,
                  {
                    color: colors.text,
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.chip,
                    paddingHorizontal: spacing.md,
                  },
                ]}
              />
              <TextInput
                value={customAmount}
                onChangeText={(t) => setCustomAmount(t.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                placeholder="₹ Amount"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Custom expense amount"
                style={[
                  typography.bodyMedium,
                  tabularNums,
                  styles.customAmtInput,
                  {
                    color: colors.text,
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.chip,
                    paddingHorizontal: spacing.md,
                  },
                ]}
              />
              <Pressable
                onPress={addCustomItem}
                accessibilityRole="button"
                accessibilityLabel="Add custom expense"
                style={[
                  styles.addBtn,
                  {
                    minWidth: minTouchTarget,
                    minHeight: minTouchTarget,
                    borderRadius: radii.chip,
                    backgroundColor: colors.primarySoft,
                  },
                ]}
              >
                <Plus size={20} color={colors.primary} />
              </Pressable>
            </View>
          </Card>

          <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
            <Button label="Continue" fullWidth onPress={handleContinue} />
            <Button
              label="Skip for now"
              variant="ghost"
              fullWidth
              onPress={() => router.push('/(onboarding)/method')}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  indicatorCard: {},
  indicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    minWidth: 112,
    height: 44,
  },
  smallInput: {
    flex: 1,
    textAlign: 'right',
    paddingLeft: 4,
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  customNameInput: {
    flex: 1.4,
    height: 44,
  },
  customAmtInput: {
    flex: 1,
    height: 44,
  },
  addBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

