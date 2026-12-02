import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { AmountText, BottomSheet, Button, Card, Chip } from '@/components';
import { parseRupeeInputToPaise, toISODateString } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Goal } from '@/types';

interface ContributeGoalSheetProps {
  visible: boolean;
  onClose: () => void;
  goal: Goal | null;
  initialMode?: 'add' | 'withdraw';
  onCompleted?: (message: string, justCompleted: boolean) => void;
}

const QUICK_RUPEES = [500, 1000, 2500, 5000];

export function ContributeGoalSheet({
  visible,
  onClose,
  goal,
  initialMode = 'add',
  onCompleted,
}: ContributeGoalSheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();
  const contributeToGoal = useFinanceStore((s) => s.contributeToGoal);

  const [mode, setMode] = useState<'add' | 'withdraw'>(initialMode);
  const [amountRupees, setAmountRupees] = useState('');
  const [date, setDate] = useState(() => toISODateString(new Date()));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setMode(initialMode);
    setAmountRupees('');
    setDate(toISODateString(new Date()));
    setNote('');
    setError(null);
  }, [visible, initialMode]);

  if (!goal) return null;

  const remainingPaise = Math.max(0, goal.targetPaise - goal.savedPaise);
  const parsedPaise = parseRupeeInputToPaise(amountRupees) ?? 0;
  const previewSavedPaise =
    mode === 'add'
      ? goal.savedPaise + parsedPaise
      : Math.max(0, goal.savedPaise - parsedPaise);

  const handleSubmit = async () => {
    const cleanPaise = parseRupeeInputToPaise(amountRupees);
    if (!cleanPaise || cleanPaise <= 0) {
      setError('Enter a positive amount');
      return;
    }
    if (mode === 'withdraw' && cleanPaise > goal.savedPaise) {
      setError('Cannot withdraw more than current saved balance');
      return;
    }

    const res = await contributeToGoal({
      goalId: goal.id,
      amountPaise: cleanPaise,
      type: mode,
      date: date.trim() || toISODateString(new Date()),
      note: note.trim() || undefined,
    });

    if (res) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onCompleted?.(
        res.justCompleted
          ? `Congratulations! ${goal.name} reached 100%!`
          : mode === 'add'
            ? `Added ₹${amountRupees} to ${goal.name}`
            : `Withdrew ₹${amountRupees} from ${goal.name}`,
        res.justCompleted
      );
    }
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={mode === 'add' ? `Add to ${goal.name}` : `Withdraw from ${goal.name}`}
      subtitle="Manual deposit or withdrawal tracked in contribution history"
    >
      <View style={{ gap: spacing.md }}>
        <View style={styles.chipRow}>
          <Chip
            label="Add Savings"
            selected={mode === 'add'}
            accentColor={colors.success}
            onPress={() => {
              setMode('add');
              setError(null);
            }}
          />
          <Chip
            label="Withdraw"
            selected={mode === 'withdraw'}
            accentColor={colors.warning}
            onPress={() => {
              setMode('withdraw');
              setError(null);
            }}
          />
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Amount (₹)
          </Text>
          <TextInput
            value={amountRupees}
            onChangeText={(text) => {
              setAmountRupees(text.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="numeric"
            placeholder="1000"
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              typography.heading,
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

        <View style={styles.chipRow}>
          {QUICK_RUPEES.map((rupees) => (
            <Chip
              key={rupees}
              label={`+₹${rupees.toLocaleString('en-IN')}`}
              onPress={() => {
                setAmountRupees(String(rupees));
                setError(null);
              }}
            />
          ))}
          {mode === 'add' && remainingPaise > 0 ? (
            <Chip
              label="Fill remaining"
              selected
              onPress={() => {
                setAmountRupees(String(Math.ceil(remainingPaise / 100)));
                setError(null);
              }}
            />
          ) : null}
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Note (optional)
          </Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="e.g. Monthly savings transfer"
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

        <Card tinted>
          <View style={styles.previewRow}>
            <View>
              <Text style={[typography.caption, { color: colors.muted }]}>
                New balance
              </Text>
              <AmountText
                amountPaise={previewSavedPaise}
                variant="heading"
                color={colors.text}
              />
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Target
              </Text>
              <AmountText
                amountPaise={goal.targetPaise}
                variant="bodySemibold"
                color={colors.muted}
              />
            </View>
          </View>
        </Card>

        {error ? (
          <Text style={[typography.caption, { color: colors.danger }]}>
            {error}
          </Text>
        ) : null}

        <Button
          label={mode === 'add' ? 'Confirm Deposit' : 'Confirm Withdrawal'}
          variant={mode === 'add' ? 'primary' : 'secondary'}
          onPress={() => void handleSubmit()}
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
