import { useRouter } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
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
} from '@/components';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import {
  formatCurrency,
  formatIndianIntegerString,
  paiseToRupees,
  parseRupeeInputToPaise,
  resolveChipPresetText,
} from '@/lib/formatters';
import { useAuthStore, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { IncomeStream, IncomeStreamType, IncomeType } from '@/types';

const QUICK_CASH_ON_HAND = [2_000, 5_000, 10_000, 25_000];
const QUICK_INCOMES = [15_000, 30_000, 50_000, 100_000];
const EXTRA_STREAM_TYPES: { label: string; value: IncomeStreamType }[] = [
  { label: 'Salary', value: 'salary' },
  { label: 'Freelance', value: 'freelance' },
  { label: 'Rental', value: 'rental' },
  { label: 'Other', value: 'other' },
];
const STREAM_PRESET_NAMES: Partial<Record<IncomeStreamType, string>> = {
  salary: 'Salary',
  freelance: 'Freelance',
  rental: 'Rental',
  other: '',
};

export default function OnboardingIncomeScreen() {
  const router = useRouter();
  const { colors, typography, tabularNums, spacing, radii, minTouchTarget } =
    useAppTheme();

  const draft = useFinanceStore((s) => s.onboardingDraft);
  const updateDraft = useFinanceStore((s) => s.updateOnboardingDraft);
  const authUser = useAuthStore((s) => s.user);

  const [name, setName] = useState(draft.userName || authUser?.name || '');
  const [cashDigits, setCashDigits] = useState(() => {
    const cashRupees = Math.round(paiseToRupees(draft.cashOnHandPaise ?? 0));
    return cashRupees > 0 ? String(cashRupees) : '';
  });
  const [rawDigits, setRawDigits] = useState(() => {
    const rupees = Math.round(paiseToRupees(draft.monthlyIncomePaise));
    return rupees > 0 ? String(rupees) : '';
  });
  const [incomeType, setIncomeType] = useState<IncomeType>(draft.incomeType);
  const [streams, setStreams] = useState<IncomeStream[]>(draft.streams);

  // Inline extra stream adder
  const [extraName, setExtraName] = useState('');
  const [extraType, setExtraType] = useState<IncomeStreamType>('freelance');
  const [extraAmount, setExtraAmount] = useState('');
  const [extraError, setExtraError] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const formattedCash = useMemo(() => {
    if (!cashDigits) return '';
    const [whole = '0', dec] = cashDigits.split('.');
    const grouped = formatIndianIntegerString(whole || '0');
    return cashDigits.includes('.') ? `${grouped}.${dec ?? ''}` : grouped;
  }, [cashDigits]);

  const formattedAmount = useMemo(() => {
    if (!rawDigits) return '';
    const [whole = '0', dec] = rawDigits.split('.');
    const grouped = formatIndianIntegerString(whole || '0');
    return rawDigits.includes('.') ? `${grouped}.${dec ?? ''}` : grouped;
  }, [rawDigits]);

  const handleCashChange = (text: string) => {
    const cleaned = text.replace(/[^0-9.]/g, '');
    const parts = cleaned.split('.');
    const whole = (parts[0] ?? '').slice(0, 9);
    const next =
      parts.length > 1 ? `${whole}.${(parts[1] ?? '').slice(0, 2)}` : whole;
    setCashDigits(next);
  };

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
    const amtPaise = parseRupeeInputToPaise(extraAmount);
    if (!trimmed) {
      setExtraError('Enter a source name (e.g. Client / Project)');
      return;
    }
    if (amtPaise === null || amtPaise <= 0) {
      setExtraError(`Enter monthly ₹ amount for "${trimmed}"`);
      return;
    }

    const newStream: IncomeStream = {
      id: `onb-stream-${Date.now()}`,
      name: trimmed,
      type: extraType,
      defaultAmountPaise: amtPaise,
      creditDayOfMonth: extraType === 'salary' || extraType === 'rental' ? 1 : undefined,
      active: true,
    };

    setStreams((prev) => [...prev, newStream]);
    setExtraName('');
    setExtraAmount('');
    setExtraError(null);
  };

  const handleContinue = () => {
    const cashPaise =
      parseRupeeInputToPaise(cashDigits, { allowZero: true }) ?? 0;
    const primaryPaise = parseRupeeInputToPaise(rawDigits);
    if (primaryPaise === null) {
      setError('Please enter a positive monthly income');
      return;
    }

    let finalStreams = streams;
    const pendingName = extraName.trim();
    const pendingAmtRaw = extraAmount.trim();
    const isAutoPresetOnly =
      !pendingAmtRaw &&
      Object.values(STREAM_PRESET_NAMES).some(
        (label) => label && label.toLowerCase() === pendingName.toLowerCase()
      );
    if ((pendingName && !isAutoPresetOnly) || pendingAmtRaw) {
      const pendingAmtPaise = parseRupeeInputToPaise(pendingAmtRaw);
      if (!pendingName || pendingAmtPaise === null || pendingAmtPaise <= 0) {
        setExtraError(
          !pendingName
            ? 'Enter name for your extra source or clear its amount'
            : `Enter ₹ amount for "${pendingName}"`
        );
        return;
      }
      finalStreams = [
        ...streams,
        {
          id: `onb-stream-${Date.now()}`,
          name: pendingName,
          type: extraType,
          defaultAmountPaise: pendingAmtPaise,
          creditDayOfMonth:
            extraType === 'salary' || extraType === 'rental' ? 1 : undefined,
          active: true,
        },
      ];
    }

    const extraSumPaise = finalStreams.reduce(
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
      finalStreams.some((s) => s.id === 'stream-primary')
        ? finalStreams.map((s) => (s.id === 'stream-primary' ? primaryStream : s))
        : [primaryStream, ...finalStreams];

    const resolvedName = name.trim() || authUser?.name?.trim() || '';
    if (!resolvedName) {
      setError('Please enter your name');
      return;
    }

    updateDraft({
      userName: resolvedName,
      cashOnHandPaise: cashPaise,
      monthlyIncomePaise: primaryPaise + extraSumPaise,
      incomeType,
      streams: combinedStreams,
      enabledModules: { ...draft.enabledModules },
    });
    router.push('/(onboarding)/expenses');
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <OnboardingHeader step={1} totalSteps={4} />
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 20}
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
              Money & monthly income
            </Text>
            <Text
              style={[
                typography.body,
                { color: colors.muted, marginTop: spacing.xs },
              ]}
            >
              Start with the money you currently have on hand, plus your regular
              monthly income.
            </Text>

            <Card style={{ marginTop: spacing.lg }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                MONEY / SAVINGS ON HAND RIGHT NOW (OPTIONAL)
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 2 },
                ]}
              >
                Include bank balance or extra savings funds you will use for EMIs & this month’s ratio.
              </Text>
              <View
                style={[
                  styles.amountInputRow,
                  {
                    marginTop: spacing.sm,
                    borderBottomWidth: 1.5,
                    borderBottomColor: colors.border,
                    paddingBottom: spacing.xs,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.title,
                    { color: colors.periwinkle, marginRight: 6 },
                  ]}
                >
                  ₹
                </Text>
                <TextInput
                  value={formattedCash}
                  onChangeText={handleCashChange}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Money on hand in rupees"
                  style={[
                    typography.title,
                    tabularNums,
                    styles.amountInput,
                    { color: colors.text },
                  ]}
                />
              </View>
              <View style={[styles.quickRow, { marginTop: spacing.sm }]}>
                {QUICK_CASH_ON_HAND.map((amt) => (
                  <Chip
                    key={amt}
                    label={`₹${formatIndianIntegerString(String(amt))}`}
                    selected={cashDigits === String(amt)}
                    onPress={() => setCashDigits(String(amt))}
                  />
                ))}
              </View>
            </Card>

            <Card style={{ marginTop: spacing.md }}>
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
                  { label: 'Irregular / Variable', value: 'irregular' },
                ]}
              />
              {incomeType === 'irregular' ? (
                <Text
                  style={[
                    typography.caption,
                    { color: colors.muted, marginTop: spacing.sm },
                  ]}
                >
                  Income changes each month? Enter your safe minimum/average
                  here — anytime you earn more or less, tap Add money with the
                  exact amount received.
                </Text>
              ) : null}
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
                    onPress={() => {
                      setExtraType(t.value);
                      setExtraName((prev) =>
                        resolveChipPresetText({
                          currentText: prev,
                          selectedKey: t.value,
                          presetLabels: STREAM_PRESET_NAMES,
                        })
                      );
                      setExtraError(null);
                    }}
                  />
                ))}
              </View>

              <Text
                style={[
                  typography.caption,
                  { color: colors.primary, marginBottom: spacing.xs },
                ]}
              >
                {`${EXTRA_STREAM_TYPES.find((t) => t.value === extraType)?.label ??
                  'Extra'
                  } details — enter name & ₹/mo amount`}
              </Text>

              <View style={styles.customRow}>
                <TextInput
                  value={extraName}
                  onChangeText={(t) => {
                    setExtraName(t);
                    setExtraError(null);
                  }}
                  placeholder={
                    extraType === 'freelance'
                      ? 'e.g. Client / Design'
                      : extraType === 'rental'
                        ? 'e.g. Flat / Shop rent'
                        : 'Source name'
                  }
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
                  onChangeText={(t) => {
                    setExtraAmount(t.replace(/[^0-9]/g, ''));
                    setExtraError(null);
                  }}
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

              {extraError ? (
                <Text
                  style={[
                    typography.caption,
                    { color: colors.danger, marginTop: spacing.xs },
                  ]}
                >
                  {extraError}
                </Text>
              ) : null}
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
                placeholder="Enter your name"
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
