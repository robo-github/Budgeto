import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountText,
  BottomSheet,
  Button,
  Card,
  SegmentedControl,
} from '@/components';
import {
  paiseToRupees,
  parseRupeeInputToPaise,
} from '@/lib/formatters';
import { LoanPaymentUndoPayload, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Loan } from '@/types';

interface PayEmiSheetProps {
  visible: boolean;
  onClose: () => void;
  loan: Loan | null;
  onPaid?: (message: string, undo: LoanPaymentUndoPayload) => void;
}

type PaymentMode = 'regular' | 'partial' | 'prepay';

export function PayEmiSheet({
  visible,
  onClose,
  loan,
  onPaid,
}: PayEmiSheetProps) {
  const { colors, typography, tabularNums, spacing, radii } = useAppTheme();
  const markLoanEmiPaid = useFinanceStore((s) => s.markLoanEmiPaid);

  const [mode, setMode] = useState<PaymentMode>('regular');
  const [partialText, setPartialText] = useState('');
  const [extraPrepayText, setExtraPrepayText] = useState('');
  const [lateFeeText, setLateFeeText] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !loan) return;
    setMode('regular');
    setPartialText(String(Math.round(paiseToRupees(loan.emiPaise) / 2)));
    setExtraPrepayText('');
    setLateFeeText('');
    setError(null);
  }, [visible, loan]);

  if (!loan) return null;

  const basePaidPaise =
    mode === 'partial'
      ? parseRupeeInputToPaise(partialText, { allowZero: true }) ?? 0
      : loan.emiPaise;
  const extraPrepayPaise =
    mode === 'prepay'
      ? parseRupeeInputToPaise(extraPrepayText, { allowZero: true }) ?? 0
      : 0;
  const lateFeePaise =
    parseRupeeInputToPaise(lateFeeText, { allowZero: true }) ?? 0;

  const totalOutflowPaise = basePaidPaise + extraPrepayPaise + lateFeePaise;

  const handleConfirm = async () => {
    if (totalOutflowPaise <= 0) {
      setError('Enter a positive payment amount');
      return;
    }

    const undo = await markLoanEmiPaid({
      loanId: loan.id,
      paidPaise: basePaidPaise,
      extraPrepaymentPaise: extraPrepayPaise,
      lateFeePaise,
      isPartial: mode === 'partial',
    });

    if (undo) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onPaid?.(`Recorded payment for ${loan.name}`, undo);
      onClose();
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={`Pay ${loan.name}`}
      subtitle="Logs an expense in your EMIs bucket & updates principal"
    >
      <SegmentedControl<PaymentMode>
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
        }}
        options={[
          { label: 'Regular EMI', value: 'regular' },
          { label: 'Partial', value: 'partial' },
          { label: 'Extra Prepay', value: 'prepay' },
        ]}
      />

      {mode === 'partial' ? (
        <View style={{ marginTop: spacing.md }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            PARTIAL PAYMENT AMOUNT (₹)
          </Text>
          <TextInput
            value={partialText}
            onChangeText={(t) => {
              setPartialText(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="1000"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Partial payment amount"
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
        </View>
      ) : null}

      {mode === 'prepay' ? (
        <View style={{ marginTop: spacing.md }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            EXTRA PREPAYMENT TOWARDS PRINCIPAL (₹)
          </Text>
          <TextInput
            value={extraPrepayText}
            onChangeText={(t) => {
              setExtraPrepayText(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="2000"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Extra prepayment amount"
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
        </View>
      ) : null}

      <View style={{ marginTop: spacing.md }}>
        <Text style={[typography.caption, { color: colors.muted }]}>
          LATE FEE (₹ OPTIONAL)
        </Text>
        <TextInput
          value={lateFeeText}
          onChangeText={(t) => setLateFeeText(t.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Optional late fee"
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

      <Card
        style={{
          marginTop: spacing.lg,
          backgroundColor: colors.surfaceElevated,
          padding: spacing.lg,
        }}
      >
        <View style={styles.rowBetween}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            TOTAL PAYMENT
          </Text>
          <AmountText
            amountPaise={totalOutflowPaise}
            variant="title"
            color={colors.emis}
          />
        </View>
      </Card>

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
        <Button label="Confirm Payment" fullWidth onPress={handleConfirm} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  input: {
    height: 46,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});

