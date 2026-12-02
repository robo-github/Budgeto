import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AmountText } from '@/components/money';
import { IconBadge } from '@/components/ui';
import { useAppTheme } from '@/theme';

interface TransactionRowProps {
  title: string;
  subtitle: string;
  amountPaise: number;
  type: 'income' | 'expense' | 'transfer';
  icon: string;
  color: string;
  onPress?: () => void;
}

export function TransactionRow({
  title,
  subtitle,
  amountPaise,
  type,
  icon,
  color,
  onPress,
}: TransactionRowProps) {
  const { colors, typography, spacing, minTouchTarget } = useAppTheme();
  const isIncome = type === 'income';
  const signedAmount = isIncome ? Math.abs(amountPaise) : -Math.abs(amountPaise);

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={`${title}, ${subtitle}`}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: Math.max(56, minTouchTarget),
          paddingVertical: spacing.sm,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
    >
      <IconBadge icon={icon} color={color} size={42} />
      <View style={[styles.center, { marginHorizontal: spacing.md }]}>
        <Text
          style={[typography.bodyMedium, { color: colors.text }]}
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text
          style={[typography.caption, { color: colors.muted, marginTop: 2 }]}
          numberOfLines={1}
        >
          {subtitle}
        </Text>
      </View>
      <AmountText
        amountPaise={signedAmount}
        variant="bodySemibold"
        showPlusSign={isIncome}
        color={isIncome ? colors.success : colors.text}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  center: {
    flex: 1,
  },
});

