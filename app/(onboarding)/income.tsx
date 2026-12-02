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

import {
  Button,
  Card,
  Chip,
  SegmentedControl,
  ToggleRow,
} from '@/components';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import {
  formatCurrency,
  formatIndianIntegerString,
  paiseToRupees,
  parseRupeeInputToPaise,
} from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { IncomeStream, IncomeStreamType, IncomeType } from '@/types';

const QUICK_INCOMES = [15_000, 30_000, 50_000, 100_000];
const EXTRA_STREAM_TYPES: { label: string; value: IncomeStreamType }[] = [
  { label: 'Salary', value: 'salary' },
  { label: 'Freelance', value: 'freelance' },
  { label: 'Gig / Delivery', value: 'gig' },
  { label: 'Rental', value: 'rental' },
  { label: 'Other', value: 'other' },
];

export default function OnboardingIncomeScreen() {
  const router = useRouter();
  const { colors, typography, tabularNums, spacing, radii, minTouchTarget } =
    useAppTheme();

  const draft = useFinanceStore((s) => s.onboardingDraft);
  const updateDraft = useFinanceStore((s) => s.updateOnboardingDraft);

  const [name, setName] = useState(draft.userName);
  const [rawDigits, setRawDigits] = useState(() => {
    const rupees = Math.round(paiseToRupees(draft.monthlyIncomePaise));
    return rupees > 0 ? String(rupees) : '';
  });
  const [incomeType, setIncomeType] = useState<IncomeType>(draft.incomeType);
  const [streams, setStreams] = useState<IncomeStream[]>(draft.streams);
  const [gigEnabled, setGigEnabled] = useState(draft.enabledModules.gigWork);
  const [tradingEnabled, setTradingEnabled] = useState(
    draft.enabledModules.trading
  );

  // Inline extra stream adder
  const [extraName, setExtraName] = useState('');
  const [extraType, setExtraType] = useState<IncomeStreamType>('freelance');
  const [extraAmount, setExtraAmount] = useState('');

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

  const handleAddStream = () => {
    const trimmed = extraName.trim();
    if (!trimmed) return;
    const amtPaise =
      parseRupeeInputToPaise(extraAmount, { allowZero: true }) ?? 0;

    const newStream: IncomeStream = {
      id: `onb-stream-${Date.now()}`,
      name: trimmed,
      type: extraType,
      defaultAmountPaise: amtPaise,
      creditDayOfMonth: extraType === 'salary' || extraType === 'rental' ? 1 : undefined,
      active: true,
    };

    setStreams((prev) => [...prev, newStream]);
    if (extraType === 'gig') setGigEnabled(true);
    if (extraType === 'trading') setTradingEnabled(true);
    setExtraName('');
    setExtraAmount('');
  };

  const handleContinue = () => {
    const primaryPaise = parseRupeeInputToPaise(rawDigits);
    if (primaryPaise === null) {
      setError('Please enter a positive monthly income');
      return;
    }

    const extraSumPaise = streams.reduce(
      (sum, s) => sum + s.defaultAmountPaise,
      0
    );

    const primaryStream: IncomeStream = {
      id: 'stream-primary',
      name: incomeType === 'fixed' ? 'Main Salary' : 'Primary Income',
      type: incomeType === 'fixed' ? 'salary' : 'freelance',
      defaultAmountPaise: primaryPaise,
      creditDayOfMonth: incomeType === 'fixed' ? 1 : undefined,
      active: true,
    };

    const combinedStreams =
      streams.some((s) => s.id === 'stream-primary')
        ? streams.map((s) => (s.id === 'stream-primary' ? primaryStream : s))
        : [primaryStream, ...streams];

    updateDraft({
      userName: name.trim() || 'Anand',
      monthlyIncomePaise: primaryPaise + extraSumPaise,
      incomeType,
      streams: combinedStreams,
      enabledModules: {
        gigWork: gigEnabled,
        trading: tradingEnabled,
      },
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
              Your income & profile
            </Text>
            <Text
              style={[
                typography.body,
                { color: colors.muted, marginTop: spacing.xs },
              ]}
            >
              Tell us how you earn so Budgeto only shows tools relevant to you.
            </Text>

            <Card style={{ marginTop: spacing.lg }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                PRIMARY MONTHLY INCOME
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

            <Card style={{ marginTop: spacing.md }}>
              <Text
                style={[
                  typography.bodySemibold,
                  { color: colors.text, marginBottom: spacing.sm },
                ]}
              >
                Primary income type
              </Text>
              <SegmentedControl<IncomeType>
                value={incomeType}
                onChange={setIncomeType}
                options={[
                  { label: 'Fixed salary', value: 'fixed' },
                  { label: 'Irregular / Freelance', value: 'irregular' },
                ]}
              />
            </Card>

            {/* Optional extra income streams */}
            <Card style={{ marginTop: spacing.md }}>
              <Text style={[typography.bodySemibold, { color: colors.text }]}>
                Have multiple income sources? (Optional)
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 2, marginBottom: spacing.sm },
                ]}
              >
                Add freelance, second job, rental, or side income streams.
              </Text>

              {streams
                .filter((s) => s.id !== 'stream-primary')
                .map((s) => (
                  <View
                    key={s.id}
                    style={[
                      styles.streamChipRow,
                      {
                        backgroundColor: colors.surfaceElevated,
                        borderRadius: radii.chip,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm,
                        marginBottom: spacing.sm,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.bodyMedium, { color: colors.text }]}>
                        {s.name}
                      </Text>
                      <Text style={[typography.caption, { color: colors.muted }]}>
                        {s.type}
                        {s.defaultAmountPaise > 0
                          ? ` • ${formatCurrency(s.defaultAmountPaise)}`
                          : ''}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() =>
                        setStreams((prev) => prev.filter((item) => item.id !== s.id))
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${s.name}`}
                      style={{
                        minWidth: minTouchTarget - 8,
                        minHeight: minTouchTarget - 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </Pressable>
                  </View>
                ))}

              <View style={[styles.quickRow, { marginBottom: spacing.sm }]}>
                {EXTRA_STREAM_TYPES.map((t) => (
                  <Chip
                    key={t.value}
                    label={t.label}
                    selected={extraType === t.value}
                    onPress={() => setExtraType(t.value)}
                  />
                ))}
              </View>

              <View style={styles.customRow}>
                <TextInput
                  value={extraName}
                  onChangeText={setExtraName}
                  placeholder="Source name"
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Extra income stream name"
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
                  value={extraAmount}
                  onChangeText={(t) => setExtraAmount(t.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  placeholder="₹/mo"
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Extra income monthly amount"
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
                  onPress={handleAddStream}
                  accessibilityRole="button"
                  accessibilityLabel="Add income stream"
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

            {/* Optional features */}
            <Card style={{ marginTop: spacing.md }}>
              <Text
                style={[
                  typography.bodySemibold,
                  { color: colors.text, marginBottom: spacing.xs },
                ]}
              >
                Tailor your quick actions
              </Text>
              <ToggleRow
                title="I do Delivery / Gig work"
                subtitle="Shows shift & fuel profit tracker (Swiggy, Zomato, Zepto)"
                value={gigEnabled}
                onValueChange={setGigEnabled}
              />
              <ToggleRow
                title="I trade stocks / F&O / crypto"
                subtitle="Shows Trading Capital wallet & Trades Journal"
                value={tradingEnabled}
                onValueChange={setTradingEnabled}
              />
            </Card>

            <Card style={{ marginTop: spacing.md }}>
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
  streamChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
