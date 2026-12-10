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
import { getCreditCardSummary, isCreditCardLoan } from '@/lib/calculations';
import {
  formatCurrency,
  formatDisplayDate,
  paiseToRupees,
  parseRupeeInputToPaise,
  toISODateString,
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
type CardPayMode = 'full' | 'minimum' | 'custom';

export function PayEmiSheet({
  visible,
  onClose,
  loan,
  onPaid,
}: PayEmiSheetProps) {
  const { colors, typography, tabularNums, spacing, radii } = useAppTheme();
  const markLoanEmiPaid = useFinanceStore((s) => s.markLoanEmiPaid);

  const [mode, setMode] = useState<PaymentMode>('regular');
  const [cardMode, setCardMode] = useState<CardPayMode>('full');
  const [partialText, setPartialText] = useState('');
  const [extraPrepayText, setExtraPrepayText] = useState('');
  const [customCardText, setCustomCardText] = useState('');
  const [repayDateText, setRepayDateText] = useState(() =>
    toISODateString(new Date())
  );
  const [noteText, setNoteText] = useState('');
  const [lateFeeText, setLateFeeText] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !loan) return;
    setMode('regular');
    setCardMode(loan.outstandingPaise > 0 ? 'full' : 'custom');
    setPartialText(String(Math.round(paiseToRupees(loan.emiPaise) / 2)));
    setCustomCardText(
      String(
        Math.round(
          paiseToRupees(
            loan.emiPaise > 0
              ? Math.min(loan.outstandingPaise, loan.emiPaise)
              : loan.outstandingPaise
          )
        )
      )
    );
    setExtraPrepayText('');
    setRepayDateText(toISODateString(new Date()));
    setNoteText('');
    setLateFeeText('');
    setError(null);
  }, [visible, loan]);

  if (!loan) return null;

  const isCard = isCreditCardLoan(loan);
  const cardSummary = isCard ? getCreditCardSummary(loan) : null;

  const minPlannedCardPaise =
    loan.emiPaise > 0
      ? Math.min(
          loan.outstandingPaise > 0 ? loan.outstandingPaise : loan.emiPaise,
          loan.emiPaise
        )
      : loan.outstandingPaise;

  const basePaidPaise = isCard
    ? cardMode === 'full'
      ? loan.outstandingPaise
      : cardMode === 'minimum'
        ? minPlannedCardPaise
        : parseRupeeInputToPaise(customCardText, { allowZero: true }) ?? 0
    : mode === 'partial'
      ? parseRupeeInputToPaise(partialText, { allowZero: true }) ?? 0
      : loan.emiPaise;

  const extraPrepayPaise =
    !isCard && mode === 'prepay'
      ? parseRupeeInputToPaise(extraPrepayText, { allowZero: true }) ?? 0
      : 0;
  const lateFeePaise =
    parseRupeeInputToPaise(lateFeeText, { allowZero: true }) ?? 0;

  const totalOutflowPaise = basePaidPaise + extraPrepayPaise + lateFeePaise;
  const remainingAfterRepayPaise = Math.max(
    0,
    loan.outstandingPaise - basePaidPaise - extraPrepayPaise
  );

  const handleConfirm = async () => {
    if (totalOutflowPaise <= 0) {
      setError('Enter a positive payment amount');
      return;
    }

    const cleanDate = repayDateText.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      setError('Enter a valid repay date in YYYY-MM-DD format');
      return;
    }

    const undo = await markLoanEmiPaid({
      loanId: loan.id,
      paidPaise: basePaidPaise,
      extraPrepaymentPaise: extraPrepayPaise,
      lateFeePaise,
      isPartial: isCard
        ? cardMode === 'custom' && basePaidPaise < loan.outstandingPaise
        : mode === 'partial',
      paidDate: cleanDate,
      repaymentMode: isCard ? cardMode : mode === 'partial' ? 'custom' : 'emi',
      note: noteText.trim() || undefined,
    });

    if (undo) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onPaid?.(
        isCard
          ? `Repaid ${formatCurrency(totalOutflowPaise)} on ${loan.name}`
          : `Recorded payment for ${loan.name}`,
        undo
      );
      onClose();
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={isCard ? `Repay ${loan.name}` : `Pay ${loan.name}`}
      subtitle={
        isCard
          ? 'Records your card repayment date & updates used / repaid balance'
          : 'Logs an expense in your EMIs bucket & updates principal'
      }
    >
      {isCard && cardSummary ? (
        <Card
          style={{
            marginBottom: spacing.md,
            backgroundColor: colors.surfaceElevated,
            padding: spacing.md,
          }}
        >
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                ALLOCATED / DUE NOW
              </Text>
              <AmountText
                amountPaise={cardSummary.usedPaise}
                variant="heading"
                color={colors.text}
              />
            </View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                REPAID SO FAR
              </Text>
              <AmountText
                amountPaise={cardSummary.totalRepaidPaise}
                variant="heading"
                color={colors.success}
              />
            </View>
          </View>
          {cardSummary.lastPaidDate ? (
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: 6 },
              ]}
            >
              Last repay: {formatCurrency(cardSummary.lastPaidAmountPaise)} on{' '}
              {formatDisplayDate(cardSummary.lastPaidDate)}
            </Text>
          ) : null}
        </Card>
      ) : null}

      {isCard ? (
        <SegmentedControl<CardPayMode>
          value={cardMode}
          onChange={(m) => {
            setCardMode(m);
            setError(null);
          }}
          options={[
            { label: 'Full Due', value: 'full' },
            { label: 'Min / Plan', value: 'minimum' },
            { label: 'Custom', value: 'custom' },
          ]}
        />
      ) : (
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
      )}

      {isCard && cardMode === 'custom' ? (
        <View style={{ marginTop: spacing.md }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            REPAYMENT AMOUNT (₹)
          </Text>
          <TextInput
            value={customCardText}
            onChangeText={(t) => {
              setCustomCardText(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="5000"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Credit card repayment amount"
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

      {!isCard && mode === 'partial' ? (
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

      {!isCard && mode === 'prepay' ? (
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

      <View style={[styles.rowGap, { marginTop: spacing.md }]}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            REPAY DATE (YYYY-MM-DD)
          </Text>
          <TextInput
            value={repayDateText}
            onChangeText={(t) => {
              setRepayDateText(t);
              setError(null);
            }}
            placeholder={toISODateString(new Date())}
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Repayment date"
            style={[
              typography.bodySemibold,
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
            LATE FEE (₹ OPT.)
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
      </View>

      {isCard ? (
        <View style={{ marginTop: spacing.md }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            NOTE (OPTIONAL)
          </Text>
          <TextInput
            value={noteText}
            onChangeText={setNoteText}
            placeholder="e.g. Paid via UPI / Statement cycle"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Repayment note"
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
      ) : null}

      <Card
        style={{
          marginTop: spacing.lg,
          backgroundColor: colors.surfaceElevated,
          padding: spacing.lg,
        }}
      >
        <View style={styles.rowBetween}>
          <View>
            <Text style={[typography.caption, { color: colors.muted }]}>
              {isCard ? 'TOTAL REPAYMENT' : 'TOTAL PAYMENT'}
            </Text>
            {isCard ? (
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 2 },
                ]}
              >
                Remaining due after: {formatCurrency(remainingAfterRepayPaise)}
              </Text>
            ) : null}
          </View>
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
        <Button
          label={isCard ? 'Confirm Repayment' : 'Confirm Payment'}
          fullWidth
          onPress={handleConfirm}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    height: 46,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
