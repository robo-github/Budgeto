import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountText,
  BottomSheet,
  Button,
  Chip,
  ConfirmDialog,
} from '@/components';
import {
  BucketSummary,
  exceedsTradingCap,
  requiresTradingTransferWarning,
} from '@/lib/calculations';
import { formatCurrency, parseRupeeInputToPaise } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

interface MoveMoneySheetProps {
  visible: boolean;
  onClose: () => void;
  bucketSummaries: BucketSummary[];
  initialToBucketId?: string;
  onMoved?: (message: string) => void;
}

export function MoveMoneySheet({
  visible,
  onClose,
  bucketSummaries,
  initialToBucketId,
  onMoved,
}: MoveMoneySheetProps) {
  const { colors, typography, tabularNums, spacing, radii } = useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const moveMoneyBetweenBuckets = useFinanceStore(
    (s) => s.moveMoneyBetweenBuckets
  );

  const defaultFrom =
    bucketSummaries.find((b) => b.type === 'wants')?.bucketId ??
    bucketSummaries[0]?.bucketId ??
    '';
  const defaultTo =
    initialToBucketId ??
    bucketSummaries.find((b) => b.type === 'needs')?.bucketId ??
    bucketSummaries[1]?.bucketId ??
    '';

  const [fromId, setFromId] = useState(defaultFrom);
  const [toId, setToId] = useState(defaultTo);
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmMode, setConfirmMode] = useState<'trading_guard' | 'cap_guard' | null>(
    null
  );

  const fromBucket = useMemo(
    () => bucketSummaries.find((b) => b.bucketId === fromId),
    [bucketSummaries, fromId]
  );
  const toBucket = useMemo(
    () => bucketSummaries.find((b) => b.bucketId === toId),
    [bucketSummaries, toId]
  );

  const executeTransfer = async () => {
    const amountPaise = parseRupeeInputToPaise(amountText);
    if (amountPaise === null || !fromBucket || !toBucket) return;

    await moveMoneyBetweenBuckets({
      fromBucketId: fromBucket.bucketId,
      toBucketId: toBucket.bucketId,
      amountPaise,
      note,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setAmountText('');
    setNote('');
    setError(null);
    setConfirmMode(null);
    onMoved?.(
      `Moved ${formatCurrency(amountPaise)} from ${fromBucket.name} to ${toBucket.name}`
    );
    onClose();
  };

  const handlePressMove = () => {
    const amountPaise = parseRupeeInputToPaise(amountText);
    if (amountPaise === null) {
      setError('Enter a positive amount to move');
      return;
    }
    if (!fromBucket || !toBucket || fromBucket.bucketId === toBucket.bucketId) {
      setError('Select two different buckets');
      return;
    }
    if (amountPaise > fromBucket.remainingPaise) {
      setError(
        `${fromBucket.name} only has ${formatCurrency(
          Math.max(0, fromBucket.remainingPaise)
        )} left`
      );
      return;
    }

    if (requiresTradingTransferWarning(fromBucket.type, toBucket.type)) {
      setConfirmMode('trading_guard');
      return;
    }

    if (
      toBucket.type === 'trading' &&
      exceedsTradingCap(
        toBucket.allocatedPaise,
        amountPaise,
        settings.monthlyTradingCapPaise
      )
    ) {
      setConfirmMode('cap_guard');
      return;
    }

    void executeTransfer();
  };

  return (
    <>
      <BottomSheet
        visible={visible}
        onClose={onClose}
        title="Move money between buckets"
        subtitle="Cover an overspent bucket or rebalance this month"
      >
        <Text style={[typography.caption, { color: colors.muted }]}>FROM</Text>
        <View style={[styles.chipRow, { marginTop: spacing.xs }]}>
          {bucketSummaries.map((b) => (
            <Chip
              key={b.bucketId}
              label={`${b.name} (${formatCurrency(b.remainingPaise)})`}
              selected={fromId === b.bucketId}
              accentColor={b.color}
              onPress={() => {
                setFromId(b.bucketId);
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
          TO
        </Text>
        <View style={[styles.chipRow, { marginTop: spacing.xs }]}>
          {bucketSummaries.map((b) => (
            <Chip
              key={b.bucketId}
              label={b.name}
              selected={toId === b.bucketId}
              accentColor={b.color}
              onPress={() => {
                setToId(b.bucketId);
                setError(null);
              }}
            />
          ))}
        </View>

        <View style={{ marginTop: spacing.lg }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            AMOUNT (₹)
          </Text>
          <TextInput
            value={amountText}
            onChangeText={(t) => {
              setAmountText(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="500"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Transfer amount in rupees"
            style={[
              typography.heading,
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
          {fromBucket ? (
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: 4 },
              ]}
            >
              Available in {fromBucket.name}:{' '}
              <AmountText
                amountPaise={Math.max(0, fromBucket.remainingPaise)}
                variant="caption"
                color={colors.text}
              />
            </Text>
          ) : null}
        </View>

        <View style={{ marginTop: spacing.md }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            NOTE (OPTIONAL)
          </Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="e.g. Cover extra groceries"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Transfer note"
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
          <Button label="Confirm Move" fullWidth onPress={handlePressMove} />
        </View>
      </BottomSheet>

      <ConfirmDialog
        visible={confirmMode === 'trading_guard'}
        title="Protected funds warning"
        message={`Money in ${
          fromBucket?.name ?? 'this bucket'
        } is earmarked for essential obligations. Moving it into Trading Capital puts critical bills at risk.`}
        confirmLabel="Move anyway"
        cancelLabel="Keep protected"
        destructive
        onCancel={() => setConfirmMode(null)}
        onConfirm={() => void executeTransfer()}
      />

      <ConfirmDialog
        visible={confirmMode === 'cap_guard'}
        title="Monthly trading cap reached"
        message={`This transfer exceeds your monthly trading cap of ${formatCurrency(
          settings.monthlyTradingCapPaise
        )}. Are you sure you want to add more capital?`}
        confirmLabel="Confirm override"
        cancelLabel="Cancel"
        destructive
        onCancel={() => setConfirmMode(null)}
        onConfirm={() => void executeTransfer()}
      />
    </>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  input: {
    height: 46,
  },
});

