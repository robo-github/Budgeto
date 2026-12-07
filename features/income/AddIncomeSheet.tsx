import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountText,
  BottomSheet,
  Button,
  Card,
  Chip,
  ToggleRow,
} from '@/components';
import {
  formatIndianIntegerString,
  paiseToRupees,
  parseRupeeInputToPaise,
  resolveChipPresetText,
  toISODateString,
  toMonthKey,
} from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { IncomeSource, IncomeStream } from '@/types';

interface AddIncomeSheetProps {
  visible: boolean;
  onClose: () => void;
  onSaved?: (amountPaise: number) => void;
}

const SOURCES: { label: string; value: IncomeSource }[] = [
  { label: 'Salary', value: 'salary' },
  { label: 'Freelance', value: 'freelance' },
  { label: 'Rental', value: 'rental' },
  { label: 'Gift', value: 'gift' },
  { label: 'Other', value: 'other' },
];
const SOURCE_PRESET_NOTES: Partial<Record<IncomeSource, string>> = {
  salary: 'Salary',
  freelance: 'Freelance',
  rental: 'Rental',
  gift: 'Gift',
  other: '',
};

const QUICK_AMOUNTS = [1000, 5000, 15000, 50000];

export function AddIncomeSheet({
  visible,
  onClose,
  onSaved,
}: AddIncomeSheetProps) {
  const { colors, typography, tabularNums, spacing, radii } = useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const incomeStreams = useFinanceStore((s) => s.incomeStreams);
  const computeSmartSplitForIncome = useFinanceStore(
    (s) => s.computeSmartSplitForIncome
  );
  const addIncomeEntry = useFinanceStore((s) => s.addIncomeEntry);

  const today = toISODateString(new Date());
  const [rawAmount, setRawAmount] = useState('');
  const [source, setSource] = useState<IncomeSource>('salary');
  const [selectedStreamId, setSelectedStreamId] = useState<string | undefined>(
    undefined
  );
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('Salary');
  const [applyTax, setApplyTax] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeStreams = useMemo(
    () => incomeStreams.filter((s) => s.active && s.type !== 'gig'),
    [incomeStreams]
  );

  const formattedInput = useMemo(() => {
    if (!rawAmount) return '';
    const [whole = '0', dec] = rawAmount.split('.');
    const grouped = formatIndianIntegerString(whole || '0');
    return rawAmount.includes('.') ? `${grouped}.${dec ?? ''}` : grouped;
  }, [rawAmount]);

  const parsedPaise = useMemo(
    () => parseRupeeInputToPaise(rawAmount) ?? 0,
    [rawAmount]
  );

  const isVariable = source !== 'salary' && source !== 'rental';

  const liveSplit = useMemo(
    () =>
      computeSmartSplitForIncome({
        amountPaise: parsedPaise,
        monthKey: toMonthKey(date),
        isVariableIncome: isVariable,
        applyTaxSetAside: isVariable && applyTax,
      }),
    [computeSmartSplitForIncome, parsedPaise, date, isVariable, applyTax]
  );

  const handleSelectStream = (stream: IncomeStream) => {
    setSelectedStreamId(stream.id);
    setSource(stream.type as IncomeSource);
    setNote(stream.name);
    if (stream.defaultAmountPaise > 0) {
      setRawAmount(String(Math.round(paiseToRupees(stream.defaultAmountPaise))));
    }
    setError(null);
  };

  const handleSave = async () => {
    const paise = parseRupeeInputToPaise(rawAmount);
    if (paise === null) {
      setError('Enter a valid positive amount');
      return;
    }

    setSubmitting(true);
    try {
      await addIncomeEntry({
        amountPaise: paise,
        source,
        streamId: selectedStreamId,
        date,
        note,
        isStable: source === 'salary' || source === 'rental',
        applyTaxSetAside: isVariable && applyTax,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setRawAmount('');
      setNote(SOURCE_PRESET_NOTES[source] ?? '');
      setSelectedStreamId(undefined);
      setError(null);
      onSaved?.(paise);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Add money"
      subtitle="Automatically splits using your Smart Split priority"
    >
      {activeStreams.length > 0 ? (
        <View style={{ marginBottom: spacing.md }}>
          <Text
            style={[
              typography.caption,
              { color: colors.muted, marginBottom: spacing.xs },
            ]}
          >
            YOUR INCOME STREAMS
          </Text>
          <View style={styles.chipRow}>
            {activeStreams.map((stream) => (
              <Chip
                key={stream.id}
                label={stream.name}
                selected={selectedStreamId === stream.id}
                onPress={() => handleSelectStream(stream)}
              />
            ))}
          </View>
        </View>
      ) : null}

      {/* Amount */}
      <View
        style={[
          styles.amountBox,
          {
            backgroundColor: colors.surfaceElevated,
            borderRadius: radii.card,
            borderColor: error ? colors.danger : colors.border,
            borderWidth: 1,
            padding: spacing.lg,
          },
        ]}
      >
        <Text style={[typography.caption, { color: colors.muted }]}>
          AMOUNT RECEIVED
        </Text>
        <View style={[styles.amountRow, { marginTop: spacing.xs }]}>
          <Text style={[typography.display, { color: colors.primary }]}>₹</Text>
          <TextInput
            value={formattedInput}
            onChangeText={(t) => {
              const cleaned = t.replace(/[^0-9.]/g, '');
              const parts = cleaned.split('.');
              const whole = (parts[0] ?? '').slice(0, 9);
              setRawAmount(
                parts.length > 1
                  ? `${whole}.${(parts[1] ?? '').slice(0, 2)}`
                  : whole
              );
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Income amount in rupees"
            style={[
              typography.display,
              tabularNums,
              styles.amountField,
              { color: colors.text },
            ]}
          />
        </View>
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

      <View style={[styles.chipRow, { marginTop: spacing.md }]}>
        {QUICK_AMOUNTS.map((amt) => (
          <Chip
            key={amt}
            label={`+₹${formatIndianIntegerString(String(amt))}`}
            onPress={() => {
              setRawAmount(String(amt));
              setError(null);
            }}
          />
        ))}
      </View>

      {/* Source */}
      <Text
        style={[
          typography.caption,
          { color: colors.muted, marginTop: spacing.lg, marginBottom: spacing.xs },
        ]}
      >
        SOURCE
      </Text>
      <View style={styles.chipRow}>
        {SOURCES.map((s) => (
          <Chip
            key={s.value}
            label={s.label}
            selected={source === s.value}
            onPress={() => {
              setSource(s.value);
              setSelectedStreamId(undefined);
              setNote((prev) =>
                resolveChipPresetText({
                  currentText: prev,
                  selectedKey: s.value,
                  presetLabels: SOURCE_PRESET_NOTES,
                })
              );
            }}
          />
        ))}
      </View>

      {/* Date & Note */}
      <View style={[styles.rowGap, { marginTop: spacing.lg }]}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>DATE</Text>
          <TextInput
            value={date}
            onChangeText={setDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Income date"
            style={[
              typography.bodyMedium,
              {
                color: colors.text,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                paddingHorizontal: spacing.md,
                height: 44,
                marginTop: spacing.xs,
              },
            ]}
          />
        </View>
        <View style={{ flex: 1.3 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            NOTE (OPTIONAL)
          </Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="e.g. Bonus, client payout"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Income note"
            style={[
              typography.body,
              {
                color: colors.text,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                paddingHorizontal: spacing.md,
                height: 44,
                marginTop: spacing.xs,
              },
            ]}
          />
        </View>
      </View>

      {isVariable ? (
        <View style={{ marginTop: spacing.md }}>
          <ToggleRow
            title={`Set aside ${settings.taxSetAsidePercent}% for tax`}
            subtitle="Variable income may be taxable. Check with a tax professional."
            value={applyTax}
            onValueChange={setApplyTax}
          />
        </View>
      ) : null}

      {/* Live Split Preview */}
      <Card
        style={{
          marginTop: spacing.lg,
          backgroundColor: colors.surfaceElevated,
          padding: spacing.lg,
        }}
      >
        <Text style={[typography.bodySemibold, { color: colors.text }]}>
          Live Split Preview
        </Text>
        <View style={{ marginTop: spacing.sm, gap: 6 }}>
          {liveSplit.taxReservePaise > 0 ? (
            <PreviewRow
              label="Tax set-aside"
              amountPaise={liveSplit.taxReservePaise}
              color={colors.muted}
            />
          ) : null}
          {liveSplit.emisPaise > 0 ? (
            <PreviewRow
              label="1. EMIs due this month"
              amountPaise={liveSplit.emisPaise}
              color={colors.emis}
            />
          ) : null}
          <PreviewRow
            label="Needs"
            amountPaise={liveSplit.needsPaise}
            color={colors.needs}
          />
          <PreviewRow
            label="Wants"
            amountPaise={liveSplit.wantsPaise}
            color={colors.wants}
          />
          <PreviewRow
            label={
              liveSplit.emergencyFundPaise > 0
                ? 'Savings (incl. Emergency Fund)'
                : 'Savings & Investing'
            }
            amountPaise={liveSplit.savingsPaise}
            color={colors.savings}
          />
        </View>
      </Card>

      <View style={{ marginTop: spacing.xl }}>
        <Button
          label="Save & Split Money"
          fullWidth
          loading={submitting}
          onPress={handleSave}
        />
      </View>
    </BottomSheet>
  );
}

function PreviewRow({
  label,
  amountPaise,
  color,
}: {
  label: string;
  amountPaise: number;
  color: string;
}) {
  const { typography, colors } = useAppTheme();
  return (
    <View style={styles.previewRow}>
      <View style={styles.previewLeft}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={[typography.caption, { color: colors.text }]}>{label}</Text>
      </View>
      <AmountText
        amountPaise={amountPaise}
        variant="bodySemibold"
        color={color}
        animate
      />
    </View>
  );
}

const styles = StyleSheet.create({
  amountBox: {},
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  amountField: {
    flex: 1,
    paddingLeft: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
