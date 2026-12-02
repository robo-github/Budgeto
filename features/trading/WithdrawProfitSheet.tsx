import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { AmountText, BottomSheet, Button, Card } from '@/components';
import { formatCurrency, parseRupeeInputToPaise } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

interface WithdrawProfitSheetProps {
  visible: boolean;
  onClose: () => void;
  suggestedPaise?: number;
  onWithdrawn?: (message: string) => void;
}

export function WithdrawProfitSheet({
  visible,
  onClose,
  suggestedPaise = 0,
  onWithdrawn,
}: WithdrawProfitSheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();
  const withdrawTradingProfitToBudget = useFinanceStore(
    (s) => s.withdrawTradingProfitToBudget
  );

  const [amountRupees, setAmountRupees] = useState('');
  const [note, setNote] = useState('Trading profit withdrawal');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setAmountRupees(
      suggestedPaise > 0 ? String(Math.round(suggestedPaise / 100)) : ''
    );
    setNote('Trading profit withdrawal');
  }, [visible, suggestedPaise]);

  const parsedPaise = parseRupeeInputToPaise(amountRupees) ?? 0;

  const handleConfirm = async () => {
    const clean = parseRupeeInputToPaise(amountRupees);
    if (!clean || clean <= 0) {
      setError('Enter a positive profit amount to transfer');
      return;
    }
    await withdrawTradingProfitToBudget({
      amountPaise: clean,
      note,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onWithdrawn?.(
      `Moved ${formatCurrency(clean)} profit into main budget (Smart Split)`
    );
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Withdraw Profit to Budget"
      subtitle="Creates a Trading income entry split across EMIs, Needs, Wants & Savings"
    >
      <View style={{ gap: spacing.md }}>
        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Profit Amount to Withdraw (₹)
          </Text>
          <TextInput
            value={amountRupees}
            onChangeText={(t) => {
              setAmountRupees(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="numeric"
            placeholder="2000"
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

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Note
          </Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Trading profit withdrawal"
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

        {parsedPaise > 0 ? (
          <Card tinted>
            <View style={styles.rowBetween}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Added to main budget as Trading income
              </Text>
              <AmountText
                amountPaise={parsedPaise}
                variant="heading"
                color={colors.success}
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
          label="Transfer to Main Budget"
          onPress={() => void handleConfirm()}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});

