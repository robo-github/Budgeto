import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AmountText, BottomSheet, IconBadge } from '@/components';
import { getLoanDueStatus } from '@/lib/calculations';
import { formatDisplayDate } from '@/lib/formatters';
import { useAppTheme } from '@/theme';
import { Loan } from '@/types';

interface PickLoanToPaySheetProps {
  visible: boolean;
  onClose: () => void;
  loans: Loan[];
  onSelectLoan: (loan: Loan) => void;
}

export function PickLoanToPaySheet({
  visible,
  onClose,
  loans,
  onSelectLoan,
}: PickLoanToPaySheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();
  const activeLoans = loans.filter((l) => l.outstandingPaise > 0);
  const now = new Date();

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Select loan to pay"
      subtitle="Choose which EMI or loan you want to record a payment for"
    >
      <View style={{ gap: spacing.sm }}>
        {activeLoans.map((loan) => {
          const due = getLoanDueStatus(loan, now);
          return (
            <Pressable
              key={loan.id}
              onPress={() => {
                onClose();
                onSelectLoan(loan);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Pay ${loan.name}`}
              style={({ pressed }) => [
                styles.loanRow,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.chip,
                  padding: spacing.md,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <IconBadge icon="credit-card" color={colors.emis} size={40} />
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Text style={[typography.bodySemibold, { color: colors.text }]}>
                  {loan.name}
                </Text>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  {loan.type.replace('_', ' ')} •{' '}
                  {due.status === 'paid'
                    ? 'Paid this month'
                    : due.status === 'overdue'
                    ? `Overdue ${due.daysOverdue}d`
                    : due.status === 'due_today'
                    ? 'Due today'
                    : `Due ${formatDisplayDate(due.dueDateIso)}`}
                </Text>
              </View>
              <AmountText
                amountPaise={loan.emiPaise}
                variant="bodySemibold"
                color={colors.emis}
              />
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  loanRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});

