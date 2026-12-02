import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountInput,
  BottomSheet,
  Button,
  Chip,
  ToggleRow,
} from '@/components';
import { paiseToRupees, parseRupeeInputToPaise, toISODateString } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Expense } from '@/types';

interface QuickAddExpenseSheetProps {
  visible: boolean;
  onClose: () => void;
  editingExpense?: Expense | null;
  defaultBucketId?: string;
  onSaved?: (message: string) => void;
}

export function QuickAddExpenseSheet({
  visible,
  onClose,
  editingExpense,
  defaultBucketId,
  onSaved,
}: QuickAddExpenseSheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();

  const buckets = useFinanceStore((s) => s.buckets);
  const categories = useFinanceStore((s) => s.categories);
  const addExpense = useFinanceStore((s) => s.addExpense);
  const updateExpense = useFinanceStore((s) => s.updateExpense);

  const todayIso = toISODateString(new Date());
  const yesterdayIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return toISODateString(d);
  }, []);

  const fallbackBucketId =
    defaultBucketId ??
    buckets.find((b) => b.type === 'needs')?.id ??
    buckets[0]?.id ??
    'bucket-needs';

  const [amountText, setAmountText] = useState('');
  const [bucketId, setBucketId] = useState(fallbackBucketId);
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(todayIso);
  const [note, setNote] = useState('');
  const [isVehicleCost, setIsVehicleCost] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Sync form when opening for edit vs fresh add
  useEffect(() => {
    if (!visible) return;
    if (editingExpense) {
      const rupees = paiseToRupees(editingExpense.amountPaise);
      setAmountText(
        Number.isInteger(rupees) ? String(rupees) : rupees.toFixed(2)
      );
      setBucketId(editingExpense.bucketId);
      setCategoryId(editingExpense.categoryId);
      setDate(editingExpense.date);
      setNote(editingExpense.note ?? '');
      setIsVehicleCost(Boolean(editingExpense.isVehicleCost));
      setError(null);
    } else {
      const initBucket =
        defaultBucketId ??
        buckets.find((b) => b.type === 'needs')?.id ??
        buckets[0]?.id ??
        'bucket-needs';
      const firstCat = categories.find((c) => c.bucketId === initBucket);
      setAmountText('');
      setBucketId(initBucket);
      setCategoryId(firstCat?.id ?? '');
      setDate(todayIso);
      setNote('');
      setIsVehicleCost(false);
      setError(null);
    }
  }, [visible, editingExpense, defaultBucketId, buckets, categories, todayIso]);

  const bucketCategories = useMemo(
    () => categories.filter((c) => c.bucketId === bucketId),
    [categories, bucketId]
  );

  const handleSelectBucket = (nextBucketId: string) => {
    setBucketId(nextBucketId);
    const firstCat = categories.find((c) => c.bucketId === nextBucketId);
    setCategoryId(firstCat?.id ?? '');
  };

  const handleSave = async () => {
    const amountPaise = parseRupeeInputToPaise(amountText);
    if (amountPaise === null) {
      setError('Enter a positive amount');
      return;
    }

    const resolvedCategoryId =
      categoryId ||
      bucketCategories[0]?.id ||
      categories[0]?.id ||
      'cat-food';

    setSubmitting(true);
    try {
      if (editingExpense) {
        await updateExpense({
          ...editingExpense,
          amountPaise,
          bucketId,
          categoryId: resolvedCategoryId,
          date,
          note: note.trim() || undefined,
          isVehicleCost: isVehicleCost || undefined,
        });
        onSaved?.('Expense updated');
      } else {
        await addExpense({
          amountPaise,
          bucketId,
          categoryId: resolvedCategoryId,
          date,
          note,
          isVehicleCost,
        });
        onSaved?.('Expense logged');
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={editingExpense ? 'Edit expense' : 'Quick-add expense'}
      subtitle="Tap amount, bucket & category"
      maxHeightPercent={92}
    >
      <AmountInput
        value={amountText}
        onChangeValue={(next) => {
          setAmountText(next);
          setError(null);
        }}
        error={error ?? undefined}
        label=""
        quickAmountsRupees={[50, 200, 500, 2000]}
      />

      {/* Bucket chips */}
      <Text
        style={[
          typography.caption,
          { color: colors.muted, marginTop: spacing.md, marginBottom: spacing.xs },
        ]}
      >
        BUCKET
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.horizontalChips}
      >
        {buckets.map((b) => (
          <Chip
            key={b.id}
            label={b.name}
            selected={bucketId === b.id}
            accentColor={b.color}
            onPress={() => handleSelectBucket(b.id)}
          />
        ))}
      </ScrollView>

      {/* Category chips */}
      <Text
        style={[
          typography.caption,
          { color: colors.muted, marginTop: spacing.md, marginBottom: spacing.xs },
        ]}
      >
        CATEGORY
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.horizontalChips}
      >
        {bucketCategories.map((cat) => (
          <Chip
            key={cat.id}
            label={cat.name}
            selected={categoryId === cat.id}
            onPress={() => setCategoryId(cat.id)}
          />
        ))}
      </ScrollView>

      {/* Date chips & Note */}
      <View style={[styles.dateRow, { marginTop: spacing.md }]}>
        <Chip
          label="Today"
          selected={date === todayIso}
          onPress={() => setDate(todayIso)}
        />
        <Chip
          label="Yesterday"
          selected={date === yesterdayIso}
          onPress={() => setDate(yesterdayIso)}
        />
        <TextInput
          value={date}
          onChangeText={setDate}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Expense date"
          style={[
            typography.caption,
            styles.dateInput,
            {
              color: colors.text,
              backgroundColor: colors.surfaceElevated,
              borderRadius: radii.pill,
              paddingHorizontal: spacing.md,
            },
          ]}
        />
      </View>

      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="Optional note (e.g. Milk & bread)"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Expense note"
        style={[
          typography.body,
          styles.noteInput,
          {
            color: colors.text,
            backgroundColor: colors.surfaceElevated,
            borderRadius: radii.chip,
            paddingHorizontal: spacing.md,
            marginTop: spacing.md,
          },
        ]}
      />

      <View style={{ marginTop: spacing.sm }}>
        <ToggleRow
          title="Vehicle / gig work cost"
          subtitle="Fuel, bike maintenance, or recharge — deducted from gig net profit"
          value={isVehicleCost}
          onValueChange={setIsVehicleCost}
        />
      </View>

      <View style={{ marginTop: spacing.md }}>
        <Button
          label={editingExpense ? 'Save Changes' : 'Save Expense'}
          fullWidth
          loading={submitting}
          onPress={handleSave}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  horizontalChips: {
    flexDirection: 'row',
    gap: 8,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  dateInput: {
    height: 44,
    minWidth: 108,
  },
  noteInput: {
    height: 44,
  },
});
