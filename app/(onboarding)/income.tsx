import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, Chip, SegmentedControl } from '@/components';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import {
  formatIndianIntegerString,
  paiseToRupees,
  parseRupeeInputToPaise,
} from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { IncomeType } from '@/types';

const QUICK_INCOMES = [15_000, 30_000, 50_000, 100_000];

export default function OnboardingIncomeScreen() {
  const router = useRouter();
  const { colors, typography, tabularNums, spacing, radii } = useAppTheme();

  const draft = useFinanceStore((s) => s.onboardingDraft);
  const updateDraft = useFinanceStore((s) => s.updateOnboardingDraft);

  const [name, setName] = useState(draft.userName);
  const [rawDigits, setRawDigits] = useState(() => {
    const rupees = Math.round(paiseToRupees(draft.monthlyIncomePaise));
    return rupees > 0 ? String(rupees) : '';
  });
  const [incomeType, setIncomeType] = useState<IncomeType>(draft.incomeType);
  const [error, setError] = useState<string | null>(null);

  const formattedAmount = useMemo(() => {
    if (!rawDigits) return '';
    const [whole = '0', dec] = rawDigits.split('.');
    const grouped = formatIndianIntegerString(whole || '0');
    return rawDigits.includes('.') ? `${grouped}.${dec ?? ''}` : grouped;
  }, [rawDigits]);

  const handleAmountChange = (text: string) => {
    const cleaned = text.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    const whole = (parts[0] ?? '').slice(0, 9);
    const next =
      parts.length > 1 ? `${whole}.${(parts[1] ?? '').slice(0, 2)}` : whole;
    setRawDigits(next);
    setError(null);
  };

  const handleContinue = () => {
    const paise = parseRupeeInputToPaise(rawDigits);
    if (paise === null) {
      setError('Please enter a positive monthly income');
      return;
    }
    updateDraft({
      userName: name.trim() || 'Anand',
      monthlyIncomePaise: paise,
      incomeType,
    });
    router.push('/(onboarding)/expenses');
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <OnboardingHeader step={1} totalSteps={4} />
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
            justifyContent: 'space-between',
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View>
            <Text style={[typography.title, { color: colors.text }]}>
              What is your monthly income?
            </Text>
            <Text
              style={[
                typography.body,
                { color: colors.muted, marginTop: spacing.xs },
              ]}
            >
              We use this to calculate your budget buckets and smart split.
            </Text>

            <Card style={{ marginTop: spacing.xl }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                MONTHLY TAKE-HOME INCOME
              </Text>
              <View
                style={[
                  styles.amountInputRow,
                  {
                    marginTop: spacing.sm,
                    borderBottomWidth: 2,
                    borderBottomColor: error ? colors.danger : colors.primary,
                    paddingBottom: spacing.sm,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.display,
                    { color: colors.primary, marginRight: 6 },
                  ]}
                >
                  ₹
                </Text>
                <TextInput
                  value={formattedAmount}
                  onChangeText={handleAmountChange}
                  keyboardType="decimal-pad"
                  placeholder="15,000"
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Monthly income in rupees"
                  style={[
                    typography.display,
                    tabularNums,
                    styles.amountInput,
                    { color: colors.text },
                  ]}
                />
              </View>

              {error ? (
                <Text
                  style={[
                    typography.caption,
                    { color: colors.danger, marginTop: spacing.xs },
                  ]}
                >
                  {error}
                </Text>
              ) : null}

              <View style={[styles.quickRow, { marginTop: spacing.md }]}>
                {QUICK_INCOMES.map((amt) => (
                  <Chip
                    key={amt}
                    label={`₹${formatIndianIntegerString(String(amt))}`}
                    selected={rawDigits === String(amt)}
                    onPress={() => {
                      setRawDigits(String(amt));
                      setError(null);
                    }}
                  />
                ))}
              </View>
            </Card>

            <Card style={{ marginTop: spacing.lg }}>
              <Text
                style={[
                  typography.bodySemibold,
                  { color: colors.text, marginBottom: spacing.sm },
                ]}
              >
                Income type
              </Text>
              <SegmentedControl<IncomeType>
                value={incomeType}
                onChange={setIncomeType}
                options={[
                  { label: 'Fixed salary', value: 'fixed' },
                  { label: 'Irregular / Freelance', value: 'irregular' },
                ]}
              />
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: spacing.sm },
                ]}
              >
                {incomeType === 'fixed'
                  ? 'Predictable monthly paycheck on a set date.'
                  : 'Variable deposits — split each payout whenever it arrives.'}
              </Text>
            </Card>

            <Card style={{ marginTop: spacing.lg }}>
              <Text
                style={[
                  typography.bodySemibold,
                  { color: colors.text, marginBottom: spacing.xs },
                ]}
              >
                Your first name
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Anand"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Your first name"
                style={[
                  typography.body,
                  {
                    color: colors.text,
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.chip,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.md,
                    minHeight: 46,
                  },
                ]}
              />
            </Card>
          </View>

          <View style={{ marginTop: spacing.xl }}>
            <Button label="Continue" fullWidth onPress={handleContinue} />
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
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  amountInput: {
    flex: 1,
    padding: 0,
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});

