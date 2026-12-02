import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Pencil, Trash2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  AmountText,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ProgressRing,
  Snackbar,
} from '@/components';
import { AddLoanSheet, PayEmiSheet } from '@/features/loans';
import {
  generateAmortizationSchedule,
  getLoanDueStatus,
  getLoanPayoffSummary,
} from '@/lib/calculations';
import { formatCurrency, formatDisplayDate } from '@/lib/formatters';
import { LoanPaymentUndoPayload, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function LoanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, typography, tabularNums, spacing, minTouchTarget } =
    useAppTheme();

  const loans = useFinanceStore((s) => s.loans);
  const deleteLoan = useFinanceStore((s) => s.deleteLoan);
  const undoLoanPayment = useFinanceStore((s) => s.undoLoanPayment);

  const [paySheetOpen, setPaySheetOpen] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAllSchedule, setShowAllSchedule] = useState(false);
  const [undoPayload, setUndoPayload] = useState<LoanPaymentUndoPayload | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  const loan = loans.find((l) => l.id === id) ?? null;
  const now = useMemo(() => new Date(), []);

  const schedule = useMemo(() => {
    if (!loan || loan.outstandingPaise <= 0) return [];
    return generateAmortizationSchedule({
      principalPaise: loan.outstandingPaise,
      annualInterestRate: loan.annualInterestRate,
      tenureMonths: Math.max(1, loan.tenureMonths - loan.emisPaid),
      emiPaise: loan.emiPaise,
      dueDay: loan.dueDay,
    });
  }, [loan]);

  if (!loan) {
    return (
      <View
        style={[
          styles.container,
          { backgroundColor: colors.background, padding: spacing.xl },
        ]}
      >
        <EmptyState
          title="Loan not found"
          description="This loan may have been deleted."
        />
      </View>
    );
  }

  const due = getLoanDueStatus(loan, now);
  const payoff = getLoanPayoffSummary(loan, now);
  const paidRatio =
    loan.tenureMonths > 0 ? Math.min(1, loan.emisPaid / loan.tenureMonths) : 0;

  const displayedSchedule = showAllSchedule ? schedule : schedule.slice(0, 12);

  return (
    <>
      <Stack.Screen
        options={{
          title: loan.name,
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable
                onPress={() => setEditSheetOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Edit loan"
                style={{
                  minWidth: minTouchTarget,
                  minHeight: minTouchTarget,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Pencil size={19} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => setConfirmDelete(true)}
                accessibilityRole="button"
                accessibilityLabel="Delete loan"
                style={{
                  minWidth: minTouchTarget,
                  minHeight: minTouchTarget,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Trash2 size={19} color={colors.danger} />
              </Pressable>
            </View>
          ),
        }}
      />

      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentContainerStyle={{
          padding: spacing.xl,
          gap: spacing.lg,
          paddingBottom: spacing.xxxl,
        }}
      >
        <Card>
          <View style={styles.topRow}>
            <ProgressRing
              progress={paidRatio}
              size={68}
              strokeWidth={6}
              color={colors.emis}
              centerContent={
                <Text
                  style={[
                    typography.caption,
                    tabularNums,
                    { color: colors.text },
                  ]}
                >
                  {Math.round(paidRatio * 100)}%
                </Text>
              }
            />
            <View style={{ flex: 1, marginLeft: spacing.lg }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                OUTSTANDING BALANCE
              </Text>
              <AmountText
                amountPaise={loan.outstandingPaise}
                variant="title"
                color={colors.text}
              />
              <Text style={[typography.caption, { color: colors.muted }]}>
                {loan.lender} • {loan.annualInterestRate}% p.a. •{' '}
                {loan.emisPaid}/{loan.tenureMonths} EMIs paid
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.metaGrid,
              {
                marginTop: spacing.lg,
                paddingTop: spacing.md,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Monthly EMI
              </Text>
              <AmountText
                amountPaise={loan.emiPaise}
                variant="bodySemibold"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Interest left
              </Text>
              <AmountText
                amountPaise={payoff.totalInterestRemainingPaise}
                variant="bodySemibold"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Ends
              </Text>
              <Text style={[typography.bodySemibold, { color: colors.text }]}>
                {formatDisplayDate(payoff.endDateIso)}
              </Text>
            </View>
          </View>

          <View style={{ marginTop: spacing.lg }}>
            <Button
              label={
                loan.outstandingPaise <= 0
                  ? 'Loan fully paid'
                  : due.status === 'paid'
                  ? 'Make extra prepayment'
                  : 'Pay EMI / Prepay'
              }
              disabled={loan.outstandingPaise <= 0}
              fullWidth
              onPress={() => setPaySheetOpen(true)}
            />
          </View>
        </Card>

        {/* Amortization Schedule */}
        <Card>
          <View style={styles.scheduleHeader}>
            <Text style={[typography.heading, { color: colors.text }]}>
              Amortization Schedule
            </Text>
            <Text style={[typography.caption, { color: colors.muted }]}>
              {schedule.length} months left
            </Text>
          </View>

          <View style={[styles.tableHeader, { marginTop: spacing.md }]}>
            <Text style={[typography.caption, { color: colors.muted, flex: 1 }]}>
              Date
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, flex: 1, textAlign: 'right' },
              ]}
            >
              Principal
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, flex: 1, textAlign: 'right' },
              ]}
            >
              Interest
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, flex: 1.1, textAlign: 'right' },
              ]}
            >
              Balance
            </Text>
          </View>

          {displayedSchedule.map((row) => (
            <View
              key={row.monthIndex}
              style={[
                styles.tableRow,
                {
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                  paddingVertical: spacing.sm,
                },
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  tabularNums,
                  { color: colors.text, flex: 1 },
                ]}
              >
                {row.dueDate.slice(0, 7)}
              </Text>
              <Text
                style={[
                  typography.caption,
                  tabularNums,
                  { color: colors.success, flex: 1, textAlign: 'right' },
                ]}
              >
                {formatCurrency(row.principalPaise)}
              </Text>
              <Text
                style={[
                  typography.caption,
                  tabularNums,
                  { color: colors.warning, flex: 1, textAlign: 'right' },
                ]}
              >
                {formatCurrency(row.interestPaise)}
              </Text>
              <Text
                style={[
                  typography.caption,
                  tabularNums,
                  { color: colors.muted, flex: 1.1, textAlign: 'right' },
                ]}
              >
                {formatCurrency(row.closingBalancePaise)}
              </Text>
            </View>
          ))}

          {schedule.length > 12 ? (
            <View style={{ marginTop: spacing.md }}>
              <Button
                label={
                  showAllSchedule
                    ? 'Show first 12 months'
                    : `Show all ${schedule.length} months`
                }
                variant="ghost"
                fullWidth
                onPress={() => setShowAllSchedule((v) => !v)}
              />
            </View>
          ) : null}
        </Card>
      </ScrollView>

      <PayEmiSheet
        visible={paySheetOpen}
        onClose={() => setPaySheetOpen(false)}
        loan={loan}
        onPaid={(msg, undo) => {
          setUndoPayload(undo);
          setToast(msg);
        }}
      />

      <AddLoanSheet
        visible={editSheetOpen}
        onClose={() => setEditSheetOpen(false)}
        editingLoan={loan}
        onSaved={(name) => setToast(`Updated ${name}`)}
      />

      <ConfirmDialog
        visible={confirmDelete}
        title="Delete this loan?"
        message={`Remove ${loan.name} from Budgeto? Existing logged EMI expenses remain in your expense history.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          await deleteLoan(loan.id);
          router.back();
        }}
      />

      <Snackbar
        visible={toast !== null}
        message={toast ?? ''}
        durationMs={10000}
        actionLabel={undoPayload ? 'Undo' : undefined}
        onAction={
          undoPayload
            ? () => {
                void undoLoanPayment(undoPayload);
                setUndoPayload(null);
              }
            : undefined
        }
        onDismiss={() => {
          setToast(null);
          setUndoPayload(null);
        }}
        tone="success"
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  scheduleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tableHeader: {
    flexDirection: 'row',
    paddingBottom: 6,
  },
  tableRow: {
    flexDirection: 'row',
  },
});

