import * as Haptics from 'expo-haptics';
import { Trash2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { BottomSheet, Button, Chip, IconBadge } from '@/components';
import {
  formatCurrency,
  parseRupeeInputToPaise,
  resolveChipPresetText,
} from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { IncomeStreamType } from '@/types';

interface ManageStreamsSheetProps {
  visible: boolean;
  onClose: () => void;
  onAdded?: (name: string) => void;
}

const STREAM_TYPES: { label: string; value: IncomeStreamType }[] = [
  { label: 'Fixed Salary', value: 'salary' },
  { label: 'Freelance', value: 'freelance' },
  { label: 'Rental', value: 'rental' },
  { label: 'Other', value: 'other' },
];
const STREAM_PRESETS: Partial<Record<IncomeStreamType, string>> = {
  salary: 'Fixed Salary',
  freelance: 'Freelance',
  rental: 'Rental',
  other: '',
};

export function ManageStreamsSheet({
  visible,
  onClose,
  onAdded,
}: ManageStreamsSheetProps) {
  const { colors, typography, tabularNums, spacing, radii, minTouchTarget } =
    useAppTheme();

  const incomeStreams = useFinanceStore((s) => s.incomeStreams);
  const addIncomeStream = useFinanceStore((s) => s.addIncomeStream);
  const toggleIncomeStream = useFinanceStore((s) => s.toggleIncomeStream);
  const deleteIncomeStream = useFinanceStore((s) => s.deleteIncomeStream);

  const [type, setType] = useState<IncomeStreamType>('salary');
  const [name, setName] = useState('Fixed Salary');
  const [amount, setAmount] = useState('');
  const [creditDay, setCreditDay] = useState('1');
  const [error, setError] = useState<string | null>(null);

  const isScheduledFixed = type === 'salary' || type === 'rental';

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Enter a name for this income stream');
      return;
    }
    const defaultAmountPaise =
      parseRupeeInputToPaise(amount, { allowZero: !isScheduledFixed }) ?? 0;
    if (isScheduledFixed && defaultAmountPaise <= 0) {
      setError('Enter expected monthly amount');
      return;
    }

    const dayNum = Math.min(31, Math.max(1, Number.parseInt(creditDay, 10) || 1));

    await addIncomeStream({
      name: name.trim(),
      type,
      defaultAmountPaise,
      creditDayOfMonth: isScheduledFixed ? dayNum : undefined,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setName(STREAM_PRESETS[type] ?? '');
    setAmount('');
    setError(null);
    onAdded?.(name.trim());
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Your income streams"
      subtitle="Add all sources — Budgeto adapts quick actions to match"
    >
      {incomeStreams.length > 0 ? (
        <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
          {incomeStreams.map((stream) => (
            <View
              key={stream.id}
              style={[
                styles.streamRow,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.chip,
                  padding: spacing.md,
                },
              ]}
            >
              <IconBadge
                icon={
                  stream.type === 'gig'
                    ? 'bike'
                    : stream.type === 'trading'
                    ? 'candlestick-chart'
                    : 'briefcase'
                }
                color={colors.primary}
                size={36}
              />
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Text style={[typography.bodySemibold, { color: colors.text }]}>
                  {stream.name}
                </Text>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  {stream.type.toUpperCase()}
                  {stream.defaultAmountPaise > 0
                    ? ` • ${formatCurrency(stream.defaultAmountPaise)}`
                    : ''}
                  {stream.creditDayOfMonth
                    ? ` • Day ${stream.creditDayOfMonth}`
                    : ''}
                </Text>
              </View>
              <Switch
                value={stream.active}
                onValueChange={() => void toggleIncomeStream(stream.id)}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.white}
                accessibilityLabel={`Toggle ${stream.name}`}
              />
              <Pressable
                onPress={() => void deleteIncomeStream(stream.id)}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${stream.name}`}
                style={{
                  minWidth: minTouchTarget - 6,
                  minHeight: minTouchTarget - 6,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginLeft: 4,
                }}
              >
                <Trash2 size={17} color={colors.danger} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={[typography.caption, { color: colors.muted }]}>
        ADD NEW INCOME STREAM
      </Text>
      <View style={[styles.chipRow, { marginTop: spacing.xs }]}>
        {STREAM_TYPES.map((t) => (
          <Chip
            key={t.value}
            label={t.label}
            selected={type === t.value}
            onPress={() => {
              setType(t.value);
              setName((prev) =>
                resolveChipPresetText({
                  currentText: prev,
                  selectedKey: t.value,
                  presetLabels: STREAM_PRESETS,
                })
              );
              setError(null);
            }}
          />
        ))}
      </View>

      <Text
        style={[
          typography.caption,
          { color: colors.muted, marginTop: spacing.md },
        ]}
      >
        STREAM NAME
      </Text>
      <TextInput
        value={name}
        onChangeText={(t) => {
          setName(t);
          setError(null);
        }}
        placeholder={
          type === 'salary'
            ? 'e.g. Main Job Salary'
            : type === 'freelance'
            ? 'e.g. Design Retainer'
            : type === 'rental'
            ? 'e.g. Room Rent Income'
            : 'e.g. Side Income'
        }
        placeholderTextColor={colors.muted}
        accessibilityLabel="Income stream name"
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

      <View style={[styles.rowGap, { marginTop: spacing.md }]}>
        <View style={{ flex: 1.4 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            {isScheduledFixed
              ? 'EXPECTED AMOUNT (₹)'
              : 'TYPICAL AMOUNT (₹ OPT.)'}
          </Text>
          <TextInput
            value={amount}
            onChangeText={(t) => {
              setAmount(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="15000"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Expected amount"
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
        {isScheduledFixed ? (
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              CREDIT DAY
            </Text>
            <TextInput
              value={creditDay}
              onChangeText={(t) => setCreditDay(t.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder="1"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Credit day of month"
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
      </View>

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
        <Button label="Add Income Stream" fullWidth onPress={handleSave} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  streamRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  input: {
    height: 44,
  },
});
