import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet, Button, Chip } from '@/components';
import { parseRupeeInputToPaise } from '@/lib/formatters';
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
  { label: 'Gig / Delivery', value: 'gig' },
  { label: 'Other', value: 'other' },
];

export function ManageStreamsSheet({
  visible,
  onClose,
  onAdded,
}: ManageStreamsSheetProps) {
  const { colors, typography, tabularNums, spacing, radii } = useAppTheme();
  const addIncomeStream = useFinanceStore((s) => s.addIncomeStream);

  const [type, setType] = useState<IncomeStreamType>('salary');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [creditDay, setCreditDay] = useState('1');
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Enter a name for this stream');
      return;
    }
    const defaultAmountPaise =
      type === 'salary' ? parseRupeeInputToPaise(amount) ?? 0 : 0;
    if (type === 'salary' && defaultAmountPaise <= 0) {
      setError('Enter expected monthly salary amount');
      return;
    }

    const dayNum = Math.min(31, Math.max(1, Number.parseInt(creditDay, 10) || 1));

    await addIncomeStream({
      name: name.trim(),
      type,
      defaultAmountPaise,
      creditDayOfMonth: type === 'salary' ? dayNum : undefined,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setName('');
    setAmount('');
    setError(null);
    onAdded?.(name.trim());
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Add income stream"
      subtitle="Salary streams prompt a 1-tap arrival check on payday"
    >
      <Text style={[typography.caption, { color: colors.muted }]}>TYPE</Text>
      <View style={[styles.chipRow, { marginTop: spacing.xs }]}>
        {STREAM_TYPES.map((t) => (
          <Chip
            key={t.value}
            label={t.label}
            selected={type === t.value}
            onPress={() => {
              setType(t.value);
              setError(null);
            }}
          />
        ))}
      </View>

      <Text
        style={[
          typography.caption,
          { color: colors.muted, marginTop: spacing.lg },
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
        placeholder={type === 'salary' ? 'e.g. TechCorp Salary' : 'e.g. Zomato'}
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

      {type === 'salary' ? (
        <View style={[styles.rowGap, { marginTop: spacing.md }]}>
          <View style={{ flex: 1.4 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              EXPECTED AMOUNT (₹)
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
              accessibilityLabel="Expected salary amount"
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
              CREDIT DAY
            </Text>
            <TextInput
              value={creditDay}
              onChangeText={(t) => setCreditDay(t.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              placeholder="1"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Salary credit day of month"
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
      ) : null}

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
        <Button label="Save Income Stream" fullWidth onPress={handleSave} />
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
});

