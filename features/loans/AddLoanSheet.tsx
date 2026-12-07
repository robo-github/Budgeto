import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountText,
  BottomSheet,
  Button,
  Card,
  Chip,
  SegmentedControl,
  ToggleRow,
} from '@/components';
import {
  calculateEmiPaise,
  calculateOutstandingAfterPayments,
} from '@/lib/calculations';
import {
  paiseToRupees,
  parseRupeeInputToPaise,
  resolveChipPresetText,
  toISODateString,
} from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Loan, LoanCadence, LoanType } from '@/types';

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

interface AddLoanSheetProps {
  visible: boolean;
  onClose: () => void;
  editingLoan?: Loan | null;
  onSaved?: (name: string) => void;
}

const LOAN_TYPES: { label: string; value: LoanType }[] = [
  { label: 'Home', value: 'home' },
  { label: 'Vehicle', value: 'vehicle' },
  { label: 'Mobile EMI', value: 'mobile' },
  { label: 'Personal', value: 'personal' },
  { label: 'Education', value: 'education' },
  { label: 'Credit Card', value: 'credit_card' },
  { label: 'Course', value: 'course' },
  { label: 'Other', value: 'other' },
];

const LOAN_PRESET_NAMES: Partial<Record<LoanType, string>> = {
  home: 'Home Loan',
  vehicle: 'Vehicle Loan',
  mobile: 'Mobile EMI',
  personal: 'Personal Loan',
  education: 'Education Loan',
  credit_card: 'Credit Card EMI',
  course: 'Course EMI',
  other: '',
};

export function AddLoanSheet({
  visible,
  onClose,
  editingLoan,
  onSaved,
}: AddLoanSheetProps) {
  const { colors, typography, tabularNums, spacing, radii } = useAppTheme();
  const upsertLoan = useFinanceStore((s) => s.upsertLoan);

  const [name, setName] = useState('Home Loan');
  const [lender, setLender] = useState('');
  const [type, setType] = useState<LoanType>('home');
  const [principal, setPrincipal] = useState('');
  const [zeroInterest, setZeroInterest] = useState(false);
  const [rate, setRate] = useState('12');
  const [tenure, setTenure] = useState('12');
  const [dueDay, setDueDay] = useState('5');
  const [cadence, setCadence] = useState<LoanCadence>('monthly');
  const [dueMonth, setDueMonth] = useState<number>(
    () => new Date().getMonth() + 1
  );
  const [emisPaid, setEmisPaid] = useState('0');
  const [customEmi, setCustomEmi] = useState('');
  const [processingFee, setProcessingFee] = useState('');
  const [prepaymentCharge, setPrepaymentCharge] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    if (editingLoan) {
      setName(editingLoan.name);
      setLender(editingLoan.lender);
      setType(editingLoan.type);
      setPrincipal(String(Math.round(paiseToRupees(editingLoan.principalPaise))));
      setZeroInterest(editingLoan.annualInterestRate === 0);
      setRate(String(editingLoan.annualInterestRate));
      setTenure(String(editingLoan.tenureMonths));
      setCadence(editingLoan.cadence ?? 'monthly');
      setDueMonth(editingLoan.dueMonth ?? new Date().getMonth() + 1);
      setDueDay(String(editingLoan.dueDay));
      setEmisPaid(String(editingLoan.emisPaid));
      setCustomEmi(String(Math.round(paiseToRupees(editingLoan.emiPaise))));
      setProcessingFee(
        editingLoan.processingFeePaise
          ? String(Math.round(paiseToRupees(editingLoan.processingFeePaise)))
          : ''
      );
      setPrepaymentCharge(
        editingLoan.prepaymentChargePercent
          ? String(editingLoan.prepaymentChargePercent)
          : ''
      );
      setError(null);
    } else {
      setName('Home Loan');
      setLender('');
      setType('home');
      setPrincipal('');
      setZeroInterest(false);
      setRate('12');
      setTenure('12');
      setCadence('monthly');
      setDueMonth(new Date().getMonth() + 1);
      setDueDay('5');
      setEmisPaid('0');
      setCustomEmi('');
      setProcessingFee('');
      setPrepaymentCharge('');
      setError(null);
    }
  }, [visible, editingLoan]);

  const principalPaise =
    parseRupeeInputToPaise(principal, { allowZero: true }) ?? 0;
  const rateNum = zeroInterest ? 0 : Math.max(0, Number.parseFloat(rate) || 0);
  const tenureNum = Math.max(1, Number.parseInt(tenure, 10) || 0);
  const paidNum = Math.max(0, Math.min(tenureNum, Number.parseInt(emisPaid, 10) || 0));

  const calculatedEmiPaise = useMemo(
    () => calculateEmiPaise(principalPaise, rateNum, tenureNum),
    [principalPaise, rateNum, tenureNum]
  );

  const effectiveEmiPaise = useMemo(() => {
    const manual = parseRupeeInputToPaise(customEmi);
    return manual ?? calculatedEmiPaise;
  }, [customEmi, calculatedEmiPaise]);

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Enter a loan name');
      return;
    }
    if (principalPaise <= 0) {
      setError('Enter a positive loan principal');
      return;
    }
    if (tenureNum <= 0) {
      setError('Tenure must be at least 1 month');
      return;
    }

    const dueDayNum = Math.max(
      1,
      Math.min(31, Number.parseInt(dueDay, 10) || 5)
    );
    const feePaise =
      parseRupeeInputToPaise(processingFee, { allowZero: true }) ?? undefined;
    const prepayPct = Number.parseFloat(prepaymentCharge) || undefined;

    const computedOutstanding = calculateOutstandingAfterPayments({
      principalPaise,
      annualInterestRate: rateNum,
      tenureMonths: tenureNum,
      paymentsMade: paidNum,
      emiPaise: effectiveEmiPaise,
    });

    const loan: Loan = {
      id: editingLoan?.id ?? `loan-${Date.now()}`,
      name: name.trim(),
      lender: lender.trim() || 'Bank / Lender',
      type,
      principalPaise,
      annualInterestRate: rateNum,
      tenureMonths: tenureNum,
      emiPaise: effectiveEmiPaise,
      cadence,
      dueMonth: cadence === 'yearly' ? dueMonth : undefined,
      dueDay: dueDayNum,
      startDate: editingLoan?.startDate ?? toISODateString(new Date()),
      emisPaid: paidNum,
      outstandingPaise: editingLoan
        ? editingLoan.outstandingPaise
        : computedOutstanding,
      processingFeePaise: feePaise && feePaise > 0 ? feePaise : undefined,
      prepaymentChargePercent:
        prepayPct && prepayPct > 0 ? prepayPct : undefined,
      lastPaidMonth: editingLoan?.lastPaidMonth,
    };

    await upsertLoan(loan);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaved?.(loan.name);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={editingLoan ? 'Edit loan' : 'Add loan or EMI'}
      subtitle="Supports reducing-balance loans, 0% EMIs, and credit card EMIs"
      maxHeightPercent={92}
    >
      <Text style={[typography.caption, { color: colors.muted }]}>LOAN TYPE</Text>
      <View style={[styles.chipRow, { marginTop: spacing.xs }]}>
        {LOAN_TYPES.map((lt) => (
          <Chip
            key={lt.value}
            label={lt.label}
            selected={type === lt.value}
            onPress={() => {
              setType(lt.value);
              if (!editingLoan) {
                setName((prev) =>
                  resolveChipPresetText({
                    currentText: prev,
                    selectedKey: lt.value,
                    presetLabels: LOAN_PRESET_NAMES,
                  })
                );
              }
              if (
                lt.value === 'credit_card' ||
                lt.value === 'course' ||
                lt.value === 'mobile'
              ) {
                setZeroInterest(true);
              }
            }}
          />
        ))}
      </View>

      <View style={[styles.rowGap, { marginTop: spacing.md }]}>
        <View style={{ flex: 1.2 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            LOAN NAME
          </Text>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(null);
            }}
            placeholder={
              type === 'mobile'
                ? 'e.g. Phone EMI'
                : type === 'other'
                  ? 'e.g. Custom Loan'
                  : 'e.g. Bike Loan'
            }
            placeholderTextColor={colors.muted}
            accessibilityLabel="Loan name"
            style={[
              typography.body,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: spacing.xs,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            LENDER
          </Text>
          <TextInput
            value={lender}
            onChangeText={setLender}
            placeholder="e.g. HDFC"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Lender name"
            style={[
              typography.body,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: spacing.xs,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
        </View>
      </View>

      <View style={[styles.rowGap, { marginTop: spacing.md }]}>
        <View style={{ flex: 1.2 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            PRINCIPAL (₹)
          </Text>
          <TextInput
            value={principal}
            onChangeText={(t) => {
              setPrincipal(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="60000"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Loan principal"
            style={[
              typography.bodySemibold,
              tabularNums,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: spacing.xs,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            TENURE (MOS)
          </Text>
          <TextInput
            value={tenure}
            onChangeText={(t) => setTenure(t.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            placeholder="24"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Loan tenure in months"
            style={[
              typography.bodySemibold,
              tabularNums,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: spacing.xs,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
        </View>
      </View>

      <View style={{ marginTop: spacing.md }}>
        <Text
          style={[
            typography.caption,
            { color: colors.muted, marginBottom: spacing.xs },
          ]}
        >
          EMI PAYMENT SCHEDULE
        </Text>
        <SegmentedControl<LoanCadence>
          value={cadence}
          onChange={setCadence}
          options={[
            { label: 'Monthly', value: 'monthly' },
            { label: 'Yearly', value: 'yearly' },
          ]}
        />
      </View>

      {cadence === 'yearly' ? (
        <View style={{ marginTop: spacing.sm }}>
          <Text
            style={[
              typography.caption,
              { color: colors.muted, marginBottom: spacing.xs },
            ]}
          >
            DUE MONTH EVERY YEAR
          </Text>
          <View style={styles.chipRow}>
            {MONTHS_SHORT.map((m) => (
              <Chip
                key={m.value}
                label={m.label}
                selected={dueMonth === m.value}
                accentColor={colors.emis}
                onPress={() => setDueMonth(m.value)}
              />
            ))}
          </View>
        </View>
      ) : null}

      <View style={{ marginTop: spacing.sm }}>
        <ToggleRow
          title="0% / No-cost EMI"
          value={zeroInterest}
          onValueChange={setZeroInterest}
        />
      </View>

      <View style={[styles.rowGap, { marginTop: spacing.xs }]}>
        {!zeroInterest ? (
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              RATE (% P.A.)
            </Text>
            <TextInput
              value={rate}
              onChangeText={(t) => setRate(t.replace(/[^0-9.]/g, ''))}
              keyboardType="decimal-pad"
              placeholder="12"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Interest rate percent per annum"
              style={[
                typography.bodySemibold,
                tabularNums,
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.chip,
                  marginTop: spacing.xs,
                  paddingHorizontal: spacing.md,
                },
              ]}
            />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            {cadence === 'yearly' ? 'DUE DATE (1–31)' : 'DUE DAY / MO (1–31)'}
          </Text>
          <TextInput
            value={dueDay}
            onChangeText={(t) => setDueDay(t.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            placeholder="5"
            placeholderTextColor={colors.muted}
            accessibilityLabel="EMI due day of month"
            style={[
              typography.bodySemibold,
              tabularNums,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: spacing.xs,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            EMIS PAID
          </Text>
          <TextInput
            value={emisPaid}
            onChangeText={(t) => setEmisPaid(t.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            accessibilityLabel="EMIs already paid"
            style={[
              typography.bodySemibold,
              tabularNums,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: spacing.xs,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
        </View>
      </View>

      {/* Optional fees & custom EMI override */}
      <View style={[styles.rowGap, { marginTop: spacing.md }]}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            EMI OVERRIDE (₹ OPT.)
          </Text>
          <TextInput
            value={customEmi}
            onChangeText={(t) => setCustomEmi(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="Auto"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Custom EMI override"
            style={[
              typography.bodySemibold,
              tabularNums,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: spacing.xs,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            PROC. FEE (₹ OPT.)
          </Text>
          <TextInput
            value={processingFee}
            onChangeText={(t) => setProcessingFee(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Processing fee"
            style={[
              typography.bodySemibold,
              tabularNums,
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: spacing.xs,
                paddingHorizontal: spacing.md,
              },
            ]}
          />
        </View>
      </View>

      <Card
        style={{
          marginTop: spacing.md,
          backgroundColor: colors.emisSoft,
          padding: spacing.md,
        }}
      >
        <View style={styles.previewRow}>
          <Text style={[typography.caption, { color: colors.emis }]}>
            {cadence === 'yearly'
              ? `YEARLY EMI • ${dueDay || 5} ${MONTHS_SHORT.find((m) => m.value === dueMonth)?.label ?? 'Jan'
              }`
              : `MONTHLY EMI • DAY ${dueDay || 5} EVERY MONTH`}
          </Text>
          <AmountText
            amountPaise={effectiveEmiPaise}
            variant="heading"
            color={colors.emis}
          />
        </View>
      </Card>

      {error ? (
        <Text
          style={[
            typography.caption,
            { color: colors.danger, marginTop: spacing.sm },
          ]}
        >
          {error}
        </Text>
      ) : null}

      <View style={{ marginTop: spacing.xl }}>
        <Button
          label={editingLoan ? 'Save Loan Changes' : 'Save Loan'}
          fullWidth
          onPress={handleSave}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    height: 44,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});

