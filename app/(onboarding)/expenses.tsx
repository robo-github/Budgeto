import { useRouter } from 'expo-router';
import { CreditCard, Plus, Trash2 } from 'lucide-react-native';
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

import { AmountText, Button, Card, Chip, IconBadge, SegmentedControl } from '@/components';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import {
  calculateNeedsPercentage,
  formatLoanScheduleLabel,
} from '@/lib/calculations';
import {
  formatCurrency,
  formatIndianIntegerString,
  paiseToRupees,
  parseRupeeInputToPaise,
  resolveChipPresetText,
  toISODateString,
} from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { FixedExpenseItem, Loan, LoanCadence, LoanType } from '@/types';

const MONTHS_SHORT = [
  { label: 'Jan', value: 1 },
  { label: 'Feb', value: 2 },
  { label: 'Mar', value: 3 },
  { label: 'Apr', value: 4 },
  { label: 'May', value: 5 },
  { label: 'Jun', value: 6 },
  { label: 'Jul', value: 7 },
  { label: 'Aug', value: 8 },
  { label: 'Sep', value: 9 },
  { label: 'Oct', value: 10 },
  { label: 'Nov', value: 11 },
  { label: 'Dec', value: 12 },
];

const LOAN_TYPE_CHIPS: { label: string; value: LoanType }[] = [
  { label: 'Home Loan', value: 'home' },
  { label: 'Bike / Car', value: 'vehicle' },
  { label: 'Mobile EMI', value: 'mobile' },
  { label: 'Personal', value: 'personal' },
  { label: 'Education', value: 'education' },
  { label: 'Credit Card', value: 'credit_card' },
  { label: 'Other', value: 'other' },
];

const ONBOARDING_LOAN_PRESETS: Partial<Record<LoanType, string>> = {
  home: 'Home Loan',
  vehicle: 'Bike / Car Loan',
  mobile: 'Mobile EMI',
  personal: 'Personal Loan',
  education: 'Education Loan',
  credit_card: 'Credit Card EMI',
  other: '',
};

export default function OnboardingExpensesScreen() {
  const router = useRouter();
  const { colors, typography, tabularNums, spacing, radii, minTouchTarget } =
    useAppTheme();

  const draft = useFinanceStore((s) => s.onboardingDraft);
  const updateDraft = useFinanceStore((s) => s.updateOnboardingDraft);

  const [items, setItems] = useState<FixedExpenseItem[]>(draft.fixedExpenses);
  const [customLabel, setCustomLabel] = useState('');
  const [customAmount, setCustomAmount] = useState('');

  const [loans, setLoans] = useState<Loan[]>(draft.onboardingLoans);
  const [loanType, setLoanType] = useState<LoanType>('home');
  const [loanCadence, setLoanCadence] = useState<LoanCadence>('monthly');
  const [loanDueMonth, setLoanDueMonth] = useState<number>(
    () => new Date().getMonth() + 1
  );
  const [loanName, setLoanName] = useState('Home Loan');
  const [loanEmi, setLoanEmi] = useState('');
  const [loanDueDay, setLoanDueDay] = useState('5');

  const totalFixedPaise = useMemo(
    () => items.reduce((sum, item) => sum + item.amountPaise, 0),
    [items]
  );

  const totalEmiPaise = useMemo(
    () => loans.reduce((sum, l) => sum + l.emiPaise, 0),
    [loans]
  );

  const combinedNeedsAndEmiPaise = totalFixedPaise + totalEmiPaise;

  const needsPercent = calculateNeedsPercentage(
    draft.monthlyIncomePaise,
    combinedNeedsAndEmiPaise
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

  const addOnboardingLoan = () => {
    const emiPaise = parseRupeeInputToPaise(loanEmi);
    if (emiPaise === null) return;
    const defaultTitle =
      LOAN_TYPE_CHIPS.find((c) => c.value === loanType)?.label ?? 'Loan';
    const dueNum = Math.max(
      1,
      Math.min(31, Number.parseInt(loanDueDay, 10) || 5)
    );

    const newLoan: Loan = {
      id: `onb-loan-${Date.now()}`,
      name: loanName.trim() || defaultTitle,
      lender: 'Bank / Lender',
      type: loanType,
      cadence: loanCadence,
      dueMonth: loanCadence === 'yearly' ? loanDueMonth : undefined,
      principalPaise:
        loanCadence === 'yearly' ? emiPaise : emiPaise * 12,
      annualInterestRate:
        loanType === 'credit_card' || loanType === 'mobile' ? 0 : 10,
      tenureMonths: 12,
      emiPaise,
      dueDay: dueNum,
      startDate: toISODateString(new Date()),
      emisPaid: 0,
      outstandingPaise:
        loanCadence === 'yearly' ? emiPaise : emiPaise * 12,
    };

    setLoans((prev) => [...prev, newLoan]);
    setLoanName(ONBOARDING_LOAN_PRESETS[loanType] ?? '');
    setLoanEmi('');
  };

  const removeCustomItem = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleContinue = () => {
    updateDraft({ fixedExpenses: items, onboardingLoans: loans });
    router.push('/(onboarding)/method');
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <OnboardingHeader step={2} totalSteps={4} />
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
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[typography.title, { color: colors.text }]}>
            Fixed expenses & EMIs
          </Text>
          <Text
            style={[
              typography.body,
              { color: colors.muted, marginTop: spacing.xs },
            ]}
          >
            Enter recurring bills and any active loans (Home, Bike, Personal,
            etc.) so Budgeto reserves them automatically.
          </Text>

          {/* Live Needs % indicator */}
          <View
            style={[
              {
                marginTop: spacing.lg,
                backgroundColor: statusBg,
                borderRadius: radii.card,
                padding: spacing.lg,
              },
            ]}
            accessibilityLiveRegion="polite"
          >
            <Text style={[typography.bodySemibold, { color: statusTone }]}>
              Needs & EMIs are {needsPercent}% of your income
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.text, marginTop: 2 },
              ]}
            >
              Fixed bills: <AmountText amountPaise={totalFixedPaise} variant="caption" />{' '}
              • EMIs ({loans.length}):{' '}
              <AmountText amountPaise={totalEmiPaise} variant="caption" />
            </Text>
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

          {/* Dynamic Multi-Loan EMIs */}
          <Card style={{ marginTop: spacing.lg }}>
            <View style={styles.titleIconRow}>
              <CreditCard size={18} color={colors.emis} />
              <Text
                style={[
                  typography.bodySemibold,
                  { color: colors.text, marginLeft: 8 },
                ]}
              >
                Active Loans / EMIs (Optional)
              </Text>
            </View>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: 2, marginBottom: spacing.sm },
              ]}
            >
              Add each loan separately (Home Loan, Bike Loan, Credit Card, etc.)
            </Text>

            {loans.map((l) => (
              <View
                key={l.id}
                style={[
                  styles.loanChipRow,
                  {
                    backgroundColor: colors.emisSoft,
                    borderRadius: radii.chip,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                    marginBottom: spacing.sm,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    {l.name}
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    {formatCurrency(l.emiPaise)}
                    {l.cadence === 'yearly' ? '/yr' : '/mo'} •{' '}
                    {formatLoanScheduleLabel(l)}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    setLoans((prev) => prev.filter((item) => item.id !== l.id))
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${l.name}`}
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

            <View style={[styles.chipRow, { marginBottom: spacing.sm }]}>
              {LOAN_TYPE_CHIPS.map((lt) => (
                <Chip
                  key={lt.value}
                  label={lt.label}
                  selected={loanType === lt.value}
                  accentColor={colors.emis}
                  onPress={() => {
                    setLoanType(lt.value);
                    setLoanName((prev) =>
                      resolveChipPresetText({
                        currentText: prev,
                        selectedKey: lt.value,
                        presetLabels: ONBOARDING_LOAN_PRESETS,
                      })
                    );
                  }}
                />
              ))}
            </View>

            <View style={{ marginBottom: spacing.sm }}>
              <SegmentedControl<LoanCadence>
                value={loanCadence}
                onChange={setLoanCadence}
                options={[
                  { label: 'Monthly EMI', value: 'monthly' },
                  { label: 'Yearly EMI', value: 'yearly' },
                ]}
              />
            </View>

            {loanCadence === 'yearly' ? (
              <View style={[styles.chipRow, { marginBottom: spacing.sm }]}>
                {MONTHS_SHORT.map((m) => (
                  <Chip
                    key={m.value}
                    label={m.label}
                    selected={loanDueMonth === m.value}
                    accentColor={colors.emis}
                    onPress={() => setLoanDueMonth(m.value)}
                  />
                ))}
              </View>
            ) : null}

            <View style={styles.customRow}>
              <TextInput
                value={loanName}
                onChangeText={setLoanName}
                placeholder={
                  loanType === 'mobile'
                    ? 'e.g. Phone / Mobile EMI'
                    : loanType === 'other'
                      ? 'Enter loan name'
                      : 'Loan name (e.g. Bike Loan)'
                }
                placeholderTextColor={colors.muted}
                accessibilityLabel="Loan name"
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
                value={loanEmi}
                onChangeText={(t) => setLoanEmi(t.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                placeholder={loanCadence === 'yearly' ? '₹/yr' : '₹/mo'}
                placeholderTextColor={colors.muted}
                accessibilityLabel="Monthly EMI amount"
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
              <TextInput
                value={loanDueDay}
                onChangeText={(t) => setLoanDueDay(t.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                placeholder="Day"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Due day"
                style={[
                  typography.bodyMedium,
                  tabularNums,
                  {
                    width: 48,
                    height: 44,
                    textAlign: 'center',
                    color: colors.text,
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.chip,
                  },
                ]}
              />
              <Pressable
                onPress={addOnboardingLoan}
                accessibilityRole="button"
                accessibilityLabel="Add loan EMI"
                style={[
                  styles.addBtn,
                  {
                    minWidth: minTouchTarget,
                    minHeight: minTouchTarget,
                    borderRadius: radii.chip,
                    backgroundColor: colors.emisSoft,
                  },
                ]}
              >
                <Plus size={20} color={colors.emis} />
              </Pressable>
            </View>
          </Card>

          {/* Add custom fixed expense */}
          <Card style={{ marginTop: spacing.lg }}>
            <Text
              style={[
                typography.bodySemibold,
                { color: colors.text, marginBottom: spacing.sm },
              ]}
            >
              Add custom fixed bill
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
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loanChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
