import * as Haptics from 'expo-haptics';
import { Repeat, Trash2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { BottomSheet, Button, Chip, IconBadge } from '@/components';
import { formatCurrency, parseRupeeInputToPaise } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

interface RecurringExpensesSheetProps {
  visible: boolean;
  onClose: () => void;
  onChanged?: (message: string) => void;
}

export function RecurringExpensesSheet({
  visible,
  onClose,
  onChanged,
}: RecurringExpensesSheetProps) {
  const { colors, typography, tabularNums, spacing, radii, minTouchTarget } =
    useAppTheme();

  const buckets = useFinanceStore((s) => s.buckets);
  const categories = useFinanceStore((s) => s.categories);
  const recurringExpenses = useFinanceStore((s) => s.recurringExpenses);
  const addRecurringExpense = useFinanceStore((s) => s.addRecurringExpense);
  const toggleRecurringExpense = useFinanceStore(
    (s) => s.toggleRecurringExpense
  );
  const deleteRecurringExpense = useFinanceStore(
    (s) => s.deleteRecurringExpense
  );

  const defaultBucket =
    buckets.find((b) => b.type === 'needs')?.id ?? 'bucket-needs';

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [bucketId, setBucketId] = useState(defaultBucket);
  const [categoryId, setCategoryId] = useState('cat-rent');
  const [error, setError] = useState<string | null>(null);

  const bucketCategories = useMemo(
    () => categories.filter((c) => c.bucketId === bucketId),
    [categories, bucketId]
  );

  const handleAdd = async () => {
    const amountPaise = parseRupeeInputToPaise(amount);
    if (!name.trim()) {
      setError('Enter a name (e.g. Rent or Netflix)');
      return;
    }
    if (amountPaise === null) {
      setError('Enter a positive amount');
      return;
    }
    const dayNum = Math.max(
      1,
      Math.min(31, Number.parseInt(dayOfMonth, 10) || 1)
    );
    const resolvedCategory =
      categoryId || bucketCategories[0]?.id || 'cat-rent';

    await addRecurringExpense({
      name: name.trim(),
      amountPaise,
      bucketId,
      categoryId: resolvedCategory,
      dayOfMonth: dayNum,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setName('');
    setAmount('');
    setError(null);
    onChanged?.(`Saved recurring rule: ${name.trim()}`);
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Recurring expenses"
      subtitle="Auto-logged on your chosen day each month"
    >
      {recurringExpenses.length > 0 ? (
        <View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
          {recurringExpenses.map((rule) => {
            const bucket = buckets.find((b) => b.id === rule.template.bucketId);
            return (
              <View
                key={rule.id}
                style={[
                  styles.ruleRow,
                  {
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.chip,
                    padding: spacing.md,
                  },
                ]}
              >
                <IconBadge
                  icon="receipt"
                  color={bucket?.color ?? colors.primary}
                  size={36}
                />
                <View style={{ flex: 1, marginLeft: spacing.md }}>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    {rule.template.name}
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    {formatCurrency(rule.template.amountPaise)} • Day{' '}
                    {rule.dayOfMonth}
                  </Text>
                </View>
                <Switch
                  value={rule.active}
                  onValueChange={() => void toggleRecurringExpense(rule.id)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={colors.white}
                  accessibilityLabel={`Toggle ${rule.template.name}`}
                />
                <Pressable
                  onPress={() => void deleteRecurringExpense(rule.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${rule.template.name}`}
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
            );
          })}
        </View>
      ) : (
        <View
          style={[
            styles.emptyBanner,
            {
              backgroundColor: colors.surfaceElevated,
              borderRadius: radii.chip,
              padding: spacing.md,
              marginBottom: spacing.lg,
            },
          ]}
        >
          <Repeat size={18} color={colors.muted} />
          <Text
            style={[
              typography.caption,
              { color: colors.muted, marginLeft: spacing.sm, flex: 1 },
            ]}
          >
            Add rent, Wi-Fi, or subscriptions below so they auto-log every
            month.
          </Text>
        </View>
      )}

      <Text style={[typography.caption, { color: colors.muted }]}>
        ADD NEW RECURRING BILL
      </Text>
      <TextInput
        value={name}
        onChangeText={(t) => {
          setName(t);
          setError(null);
        }}
        placeholder="e.g. Room Rent, Broadband"
        placeholderTextColor={colors.muted}
        accessibilityLabel="Recurring expense name"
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
            AMOUNT (₹)
          </Text>
          <TextInput
            value={amount}
            onChangeText={(t) => {
              setAmount(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="4500"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Recurring amount"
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
            DAY (1–31)
          </Text>
          <TextInput
            value={dayOfMonth}
            onChangeText={(t) => setDayOfMonth(t.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            placeholder="1"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Day of month"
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

      <Text
        style={[
          typography.caption,
          { color: colors.muted, marginTop: spacing.md, marginBottom: spacing.xs },
        ]}
      >
        BUCKET
      </Text>
      <View style={styles.chipRow}>
        {buckets
          .filter((b) => b.type === 'needs' || b.type === 'wants')
          .map((b) => (
            <Chip
              key={b.id}
              label={b.name}
              selected={bucketId === b.id}
              accentColor={b.color}
              onPress={() => {
                setBucketId(b.id);
                const first = categories.find((c) => c.bucketId === b.id);
                setCategoryId(first?.id ?? '');
              }}
            />
          ))}
      </View>

      <Text
        style={[
          typography.caption,
          { color: colors.muted, marginTop: spacing.md, marginBottom: spacing.xs },
        ]}
      >
        CATEGORY
      </Text>
      <View style={styles.chipRow}>
        {bucketCategories.map((cat) => (
          <Chip
            key={cat.id}
            label={cat.name}
            selected={categoryId === cat.id}
            onPress={() => setCategoryId(cat.id)}
          />
        ))}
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
        <Button label="Save Recurring Rule" fullWidth onPress={handleAdd} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emptyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    height: 44,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});

