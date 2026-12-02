import { Pencil, Trash2 } from 'lucide-react-native';
import React, { memo, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ReanimatedSwipeable, {
  SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import { AmountText } from '@/components/money';
import { IconBadge } from '@/components/ui';
import { useAppTheme } from '@/theme';
import { Expense } from '@/types';

interface SwipeableExpenseRowProps {
  expense: Expense;
  categoryName: string;
  categoryIcon: string;
  bucketName: string;
  bucketColor: string;
  onEdit: (expense: Expense) => void;
  onDelete: (expenseId: string) => void;
}

function SwipeableExpenseRowComponent({
  expense,
  categoryName,
  categoryIcon,
  bucketName,
  bucketColor,
  onEdit,
  onDelete,
}: SwipeableExpenseRowProps) {
  const { colors, typography, spacing, minTouchTarget } = useAppTheme();
  const swipeRef = useRef<SwipeableMethods>(null);

  const renderLeftActions = () => (
    <Pressable
      onPress={() => {
        swipeRef.current?.close();
        onEdit(expense);
      }}
      accessibilityRole="button"
      accessibilityLabel="Edit expense"
      style={[styles.swipeAction, { backgroundColor: colors.primary }]}
    >
      <Pencil size={18} color={colors.white} />
      <Text style={[typography.caption, { color: colors.white, marginTop: 2 }]}>
        Edit
      </Text>
    </Pressable>
  );

  const renderRightActions = () => (
    <Pressable
      onPress={() => {
        swipeRef.current?.close();
        onDelete(expense.id);
      }}
      accessibilityRole="button"
      accessibilityLabel="Delete expense"
      style={[styles.swipeAction, { backgroundColor: colors.danger }]}
    >
      <Trash2 size={18} color={colors.white} />
      <Text style={[typography.caption, { color: colors.white, marginTop: 2 }]}>
        Delete
      </Text>
    </Pressable>
  );

  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      friction={2}
      leftThreshold={40}
      rightThreshold={40}
      renderLeftActions={renderLeftActions}
      renderRightActions={renderRightActions}
    >
      <Pressable
        onPress={() => onEdit(expense)}
        accessibilityRole="button"
        accessibilityLabel={`${expense.note || categoryName}, ${bucketName}`}
        style={({ pressed }) => [
          styles.row,
          {
            backgroundColor: colors.card,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            minHeight: Math.max(62, minTouchTarget),
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <IconBadge icon={categoryIcon} color={bucketColor} size={40} />
        <View style={{ flex: 1, marginHorizontal: spacing.md }}>
          <Text
            style={[typography.bodyMedium, { color: colors.text }]}
            numberOfLines={1}
          >
            {expense.note || categoryName}
          </Text>
          <Text
            style={[typography.caption, { color: colors.muted, marginTop: 2 }]}
            numberOfLines={1}
          >
            {bucketName} • {categoryName}
            {expense.isVehicleCost ? ' • Vehicle' : ''}
            {expense.recurringId ? ' • Auto' : ''}
          </Text>
        </View>
        <AmountText
          amountPaise={-Math.abs(expense.amountPaise)}
          variant="bodySemibold"
          color={colors.text}
        />
      </Pressable>
    </ReanimatedSwipeable>
  );
}

export const SwipeableExpenseRow = memo(SwipeableExpenseRowComponent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  swipeAction: {
    width: 82,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

