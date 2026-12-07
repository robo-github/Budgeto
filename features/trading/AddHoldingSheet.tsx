import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountText,
  BottomSheet,
  Button,
  Card,
  Chip,
  SegmentedControl,
} from '@/components';
import { HOLDING_TYPE_META } from '@/lib/calculations';
import {
  formatCurrency,
  paiseToRupees,
  parseRupeeInputToPaise,
  resolveChipPresetText,
} from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Holding, HoldingType, InvestmentCadence } from '@/types';

interface AddHoldingSheetProps {
  visible: boolean;
  onClose: () => void;
  editingHolding?: Holding | null;
  defaultCadence?: InvestmentCadence;
  onSaved?: (holding: Holding) => void;
}

const HOLDING_TYPES: HoldingType[] = [
  'daily_plan',
  'mutual_fund_sip',
  'rd',
  'gold',
  'stock',
  'fd',
  'ppf',
  'other',
];

const HOLDING_NAME_PRESETS: Partial<Record<HoldingType, string>> = {
  daily_plan: 'Daily Bank Invest',
  mutual_fund_sip: 'Monthly SIP',
  rd: 'Recurring Deposit',
  gold: 'Gold Savings',
  stock: 'Equity Stocks',
  fd: 'Fixed Deposit',
  ppf: 'PPF Account',
  other: '',
};

type BankAccountPresetKey = 'hdfc' | 'sbi' | 'icici' | 'axis' | 'groww' | 'other';
const BANK_PRESETS: { key: BankAccountPresetKey; label: string }[] = [
  { key: 'hdfc', label: 'HDFC Bank' },
  { key: 'sbi', label: 'SBI' },
  { key: 'icici', label: 'ICICI Bank' },
  { key: 'axis', label: 'Axis Bank' },
  { key: 'groww', label: 'Groww / Zerodha' },
  { key: 'other', label: 'Other' },
];
const BANK_PRESET_LABELS: Partial<Record<BankAccountPresetKey, string>> = {
  hdfc: 'HDFC Bank',
  sbi: 'SBI',
  icici: 'ICICI Bank',
  axis: 'Axis Bank',
  groww: 'Groww / Zerodha',
  other: '',
};

function defaultTypeForCadence(cadence: InvestmentCadence): HoldingType {
  if (cadence === 'daily') return 'daily_plan';
  if (cadence === 'monthly') return 'mutual_fund_sip';
  return 'fd';
}

export function AddHoldingSheet({
  visible,
  onClose,
  editingHolding,
  defaultCadence = 'monthly',
  onSaved,
}: AddHoldingSheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();
  const upsertHolding = useFinanceStore((s) => s.upsertHolding);

  const [cadence, setCadence] = useState<InvestmentCadence>(defaultCadence);
  const [type, setType] = useState<HoldingType>(() =>
    defaultTypeForCadence(defaultCadence)
  );
  const [name, setName] = useState('');
  const [accountName, setAccountName] = useState('');
  const [installment, setInstallment] = useState('');
  const [invested, setInvested] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [sipDay, setSipDay] = useState('10');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (editingHolding) {
      const inferredCadence: InvestmentCadence =
        editingHolding.cadence ??
        (editingHolding.sipDayOfMonth ? 'monthly' : 'one_time');
      setCadence(inferredCadence);
      setType(editingHolding.type);
      setName(editingHolding.name);
      setAccountName(editingHolding.accountName ?? '');
      setInstallment(
        editingHolding.installmentPaise
          ? String(Math.round(paiseToRupees(editingHolding.installmentPaise)))
          : ''
      );
      setInvested(
        editingHolding.investedPaise > 0
          ? String(Math.round(paiseToRupees(editingHolding.investedPaise)))
          : ''
      );
      setCurrentValue(
        editingHolding.currentValuePaise > 0
          ? String(Math.round(paiseToRupees(editingHolding.currentValuePaise)))
          : ''
      );
      setSipDay(
        editingHolding.sipDayOfMonth ? String(editingHolding.sipDayOfMonth) : '10'
      );
      setNotes(editingHolding.notes ?? '');
    } else {
      const nextType = defaultTypeForCadence(defaultCadence);
      setCadence(defaultCadence);
      setType(nextType);
      setName(HOLDING_NAME_PRESETS[nextType] ?? '');
      setAccountName('');
      setInstallment('');
      setInvested('');
      setCurrentValue('');
      setSipDay('10');
      setNotes('');
    }
  }, [visible, editingHolding, defaultCadence]);

  const handleCadenceChange = (next: InvestmentCadence) => {
    setCadence(next);
    setError(null);
    if (!editingHolding) {
      const nextType = defaultTypeForCadence(next);
      setType(nextType);
      setName((prev) =>
        resolveChipPresetText({
          currentText: prev,
          selectedKey: nextType,
          presetLabels: HOLDING_NAME_PRESETS,
        })
      );
    }
  };

  const installmentPaise = parseRupeeInputToPaise(installment) ?? 0;
  const investedPaise =
    parseRupeeInputToPaise(invested, { allowZero: true }) ?? 0;
  const currentPaise = currentValue.trim()
    ? parseRupeeInputToPaise(currentValue, { allowZero: true }) ?? 0
    : investedPaise;
  const gainPaise = currentPaise - investedPaise;

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter a name for this plan or holding');
      return;
    }

    let parsedInstallment: number | undefined;
    if (cadence === 'daily' || cadence === 'monthly') {
      const instP = parseRupeeInputToPaise(installment);
      if (!instP || instP <= 0) {
        setError(
          cadence === 'daily'
            ? 'Enter daily investment ₹ amount'
            : 'Enter monthly SIP ₹ amount'
        );
        return;
      }
      parsedInstallment = instP;
    }

    let invP = 0;
    if (invested.trim()) {
      const parsedInv = parseRupeeInputToPaise(invested, { allowZero: true });
      if (parsedInv === null || parsedInv < 0) {
        setError('Invested amount cannot be negative');
        return;
      }
      invP = parsedInv;
    } else if (cadence === 'one_time') {
      setError('Enter positive invested amount');
      return;
    }

    if (cadence === 'one_time' && invP <= 0) {
      setError('Enter positive invested amount');
      return;
    }

    const valP = currentValue.trim()
      ? parseRupeeInputToPaise(currentValue, { allowZero: true })
      : invP;
    if (valP === null || valP < 0) {
      setError('Current value cannot be negative');
      return;
    }

    let parsedSipDay: number | undefined;
    if (cadence === 'monthly' || (cadence === 'one_time' && sipDay.trim())) {
      const d = Number.parseInt(sipDay, 10);
      if (!Number.isFinite(d) || d < 1 || d > 28) {
        setError('Due day must be between 1 and 28');
        return;
      }
      parsedSipDay = d;
    }

    const holding: Holding = {
      id: editingHolding?.id ?? `holding-${Date.now()}`,
      name: cleanName,
      type,
      cadence,
      installmentPaise: parsedInstallment,
      accountName: accountName.trim() || undefined,
      investedPaise: invP,
      currentValuePaise: valP,
      schemeCode: editingHolding?.schemeCode,
      units: editingHolding?.units,
      sipDayOfMonth: cadence === 'daily' ? undefined : parsedSipDay,
      lastContributionDate: editingHolding?.lastContributionDate,
      notes: notes.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    await upsertHolding(holding);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaved?.(holding);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={
        editingHolding
          ? 'Edit Investment / Plan'
          : cadence === 'daily'
            ? 'Add Daily Bank Invest Plan'
            : cadence === 'monthly'
              ? 'Add Manual Monthly SIP'
              : 'Add Long-Term Holding'
      }
      subtitle="Enter your own bank daily invest plan, monthly SIP, or asset manually"
      maxHeightPercent={92}
    >
      <View style={{ gap: spacing.md }}>
        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            INVESTMENT SCHEDULE
          </Text>
          <View style={{ marginTop: 6 }}>
            <SegmentedControl<InvestmentCadence>
              value={cadence}
              onChange={handleCadenceChange}
              options={[
                { label: 'Daily Plan', value: 'daily' },
                { label: 'Monthly SIP', value: 'monthly' },
                { label: 'One-Time', value: 'one_time' },
              ]}
            />
          </View>
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            PLAN / ASSET TYPE
          </Text>
          <View style={[styles.chipRow, { marginTop: 6 }]}>
            {HOLDING_TYPES.map((t) => (
              <Chip
                key={t}
                label={t === 'other' ? 'Other' : HOLDING_TYPE_META[t].label}
                selected={type === t}
                onPress={() => {
                  setType(t);
                  if (!editingHolding) {
                    setName((prev) =>
                      resolveChipPresetText({
                        currentText: prev,
                        selectedKey: t,
                        presetLabels: HOLDING_NAME_PRESETS,
                      })
                    );
                  }
                  setError(null);
                }}
              />
            ))}
          </View>
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            {cadence === 'daily'
              ? 'DAILY PLAN NAME'
              : cadence === 'monthly'
                ? 'MONTHLY SIP NAME'
                : 'HOLDING NAME'}
          </Text>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(null);
            }}
            placeholder={
              cadence === 'daily'
                ? 'e.g. HDFC ₹200 Daily Invest, Daily Gold'
                : cadence === 'monthly'
                  ? 'e.g. Nifty 50 SIP, Bank RD'
                  : 'e.g. SBI FD, Gold Coins'
            }
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              typography.bodyMedium,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: 6,
              },
            ]}
          />
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            BANK ACCOUNT / APP (OPTIONAL)
          </Text>
          <View style={[styles.chipRow, { marginTop: 6, marginBottom: 8 }]}>
            {BANK_PRESETS.map((bank) => (
              <Chip
                key={bank.key}
                label={bank.label}
                selected={
                  bank.key === 'other'
                    ? accountName.trim() !== '' &&
                      !Object.values(BANK_PRESET_LABELS).some(
                        (v) =>
                          v &&
                          v.toLowerCase() === accountName.trim().toLowerCase()
                      )
                    : accountName.trim().toLowerCase() ===
                      (BANK_PRESET_LABELS[bank.key] ?? '').toLowerCase()
                }
                onPress={() => {
                  setAccountName((prev) =>
                    resolveChipPresetText({
                      currentText: prev,
                      selectedKey: bank.key,
                      presetLabels: BANK_PRESET_LABELS,
                    })
                  );
                }}
              />
            ))}
          </View>
          <TextInput
            value={accountName}
            onChangeText={setAccountName}
            placeholder="e.g. HDFC Savings ••4821, SBI, Groww"
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              typography.bodyMedium,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
              },
            ]}
          />
        </View>

        {cadence !== 'one_time' ? (
          <View style={styles.rowTwo}>
            <View style={{ flex: 1.2 }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                {cadence === 'daily'
                  ? 'DAILY AMOUNT (₹ / DAY)'
                  : 'MONTHLY SIP AMOUNT (₹)'}
              </Text>
              <TextInput
                value={installment}
                onChangeText={(t) => {
                  setInstallment(t.replace(/[^0-9.]/g, ''));
                  setError(null);
                }}
                keyboardType="numeric"
                placeholder={cadence === 'daily' ? '200' : '5000'}
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  typography.bodyMedium,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.chip,
                    marginTop: 6,
                  },
                ]}
              />
            </View>
            {cadence === 'monthly' ? (
              <View style={{ flex: 1 }}>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  SIP DUE DAY (1–28)
                </Text>
                <TextInput
                  value={sipDay}
                  onChangeText={(t) => {
                    setSipDay(t.replace(/[^0-9]/g, ''));
                    setError(null);
                  }}
                  keyboardType="number-pad"
                  placeholder="10"
                  placeholderTextColor={colors.muted}
                  style={[
                    styles.input,
                    typography.bodyMedium,
                    {
                      color: colors.text,
                      borderColor: colors.border,
                      backgroundColor: colors.surfaceElevated,
                      borderRadius: radii.chip,
                      marginTop: 6,
                    },
                  ]}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {cadence === 'daily' && installmentPaise > 0 ? (
          <Card tinted>
            <View style={styles.previewRow}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Monthly Est. (30 days)
              </Text>
              <AmountText
                amountPaise={installmentPaise * 30}
                variant="heading"
                color={colors.primary}
              />
            </View>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: 4 },
              ]}
            >
              Daily reminder fires at 8:45 AM when bill & plan reminders are on.
            </Text>
          </Card>
        ) : null}

        {cadence === 'monthly' ? (
          <Card tinted>
            <Text style={[typography.caption, { color: colors.primary }]}>
              Due-date reminders will trigger 3 days before, 1 day before, and on
              day {Math.max(1, Math.min(28, Number.parseInt(sipDay, 10) || 10))}.
            </Text>
          </Card>
        ) : null}

        <View style={styles.rowTwo}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              {cadence === 'one_time'
                ? 'AMOUNT INVESTED (₹)'
                : 'INVESTED SO FAR (₹ OPT.)'}
            </Text>
            <TextInput
              value={invested}
              onChangeText={(t) => {
                setInvested(t.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="numeric"
              placeholder={cadence === 'one_time' ? '25000' : '0'}
              placeholderTextColor={colors.muted}
              style={[
                styles.input,
                typography.bodyMedium,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.chip,
                  marginTop: 6,
                },
              ]}
            />
          </View>

          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              CURRENT VALUE (₹ OPT.)
            </Text>
            <TextInput
              value={currentValue}
              onChangeText={(t) => {
                setCurrentValue(t.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="numeric"
              placeholder={invested || '0'}
              placeholderTextColor={colors.muted}
              style={[
                styles.input,
                typography.bodyMedium,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.chip,
                  marginTop: 6,
                },
              ]}
            />
          </View>
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            NOTES (OPTIONAL)
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g. Auto-debit mandate active, Emergency goal"
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              typography.bodyMedium,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: 6,
              },
            ]}
          />
        </View>

        {investedPaise > 0 ? (
          <Card tinted>
            <View style={styles.previewRow}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Unrealized Gain
              </Text>
              <AmountText
                amountPaise={gainPaise}
                showPlusSign
                variant="heading"
                color={gainPaise >= 0 ? colors.success : colors.danger}
              />
            </View>
          </Card>
        ) : null}

        {error ? (
          <Text style={[typography.caption, { color: colors.danger }]}>
            {error}
          </Text>
        ) : null}

        <Button
          label={
            editingHolding
              ? 'Save Investment Plan'
              : cadence === 'daily'
                ? `Add Daily Plan${
                    installmentPaise > 0
                      ? ` (${formatCurrency(installmentPaise)}/day)`
                      : ''
                  }`
                : cadence === 'monthly'
                  ? `Add Monthly SIP${
                      installmentPaise > 0
                        ? ` (${formatCurrency(installmentPaise)}/mo)`
                        : ''
                    }`
                  : 'Add Holding'
          }
          onPress={() => void handleSave()}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  rowTwo: {
    flexDirection: 'row',
    gap: 10,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
