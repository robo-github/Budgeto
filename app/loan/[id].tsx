import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Bell, Pencil, Plus, Trash2 } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountText,
  BottomSheet,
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
  getCreditCardSummary,
  getLoanDueStatus,
  getLoanPayoffSummary,
  isCreditCardLoan,
} from '@/lib/calculations';
import {
  formatCurrency,
  formatDisplayDate,
  parseRupeeInputToPaise,
} from '@/lib/formatters';
import { requestNotificationPermissions } from '@/lib/notifications';
import { LoanPaymentUndoPayload, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function LoanDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, typography, tabularNums, spacing, radii, minTouchTarget } =
    useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const updateSettings = useFinanceStore((s) => s.updateSettings);
  const loans = useFinanceStore((s) => s.loans);
  const deleteLoan = useFinanceStore((s) => s.deleteLoan);
  const undoLoanPayment = useFinanceStore((s) => s.undoLoanPayment);
  const addCreditCardSpend = useFinanceStore((s) => s.addCreditCardSpend);

  const [paySheetOpen, setPaySheetOpen] = useState(false);
  const [editSheetOpen, setEditSheetOpen] = useState(false);
  const [spendSheetOpen, setSpendSheetOpen] = useState(false);
  const [spendAmountText, setSpendAmountText] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAllSchedule, setShowAllSchedule] = useState(false);
  const [undoPayload, setUndoPayload] = useState<LoanPaymentUndoPayload | null>(
    null
  );
  const [toast, setToast] = useState<string | null>(null);

  const loan = loans.find((l) => l.id === id) ?? null;
  const now = useMemo(() => new Date(), []);

  const schedule = useMemo(() => {
    if (!loan || loan.outstandingPaise <= 0 || isCreditCardLoan(loan)) return [];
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

  const isCard = isCreditCardLoan(loan);
  const cardSummary = isCard ? getCreditCardSummary(loan) : null;
  const due = getLoanDueStatus(loan, now);
  const payoff = getLoanPayoffSummary(loan, now);
  const paidRatio =
    isCard && cardSummary
      ? cardSummary.limitPaise > 0
        ? Math.min(1, cardSummary.utilizationPercent / 100)
        : Math.min(1, cardSummary.repaidPercent / 100)
      : loan.tenureMonths > 0
        ? Math.min(1, loan.emisPaid / loan.tenureMonths)
        : 0;

  const displayedSchedule = showAllSchedule ? schedule : schedule.slice(0, 12);
  const cardHistory = loan.repaymentHistory ?? [];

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
                {isCard ? 'ALLOCATED / USED NOW' : 'OUTSTANDING BALANCE'}
              </Text>
              <AmountText
                amountPaise={loan.outstandingPaise}
                variant="title"
                color={colors.text}
              />
              <Text style={[typography.caption, { color: colors.muted }]}>
                {isCard && cardSummary
                  ? `${loan.lender}${
                      cardSummary.limitPaise > 0
                        ? ` • Avail ${formatCurrency(cardSummary.availablePaise)} of ${formatCurrency(cardSummary.limitPaise)}`
                        : ' • Credit Card'
                    }`
                  : `${loan.lender} • ${loan.annualInterestRate}% p.a. • ${loan.emisPaid}/${loan.tenureMonths} EMIs paid`}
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
            {isCard && cardSummary ? (
              <>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Repaid Total
                  </Text>
                  <AmountText
                    amountPaise={cardSummary.totalRepaidPaise}
                    variant="bodySemibold"
                    color={colors.success}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Last Repaid
                  </Text>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    {cardSummary.lastPaidAmountPaise > 0
                      ? formatCurrency(cardSummary.lastPaidAmountPaise)
                      : formatCurrency(0)}
                  </Text>
                  {cardSummary.lastPaidDate ? (
                    <Text style={[typography.caption, { color: colors.muted }]}>
                      {formatDisplayDate(cardSummary.lastPaidDate)}
                    </Text>
                  ) : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Next Due Date
                  </Text>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    {formatDisplayDate(due.dueDateIso)}
                  </Text>
                </View>
              </>
            ) : (
              <>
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
              </>
            )}
          </View>

          {isCard ? (
            <View style={[styles.cardActionsRow, { marginTop: spacing.lg }]}>
              <Button
                label={
                  loan.outstandingPaise > 0
                    ? 'Record Repayment'
                    : 'Advance Repayment'
                }
                disabled={loan.outstandingPaise <= 0}
                onPress={() => setPaySheetOpen(true)}
                style={{ flex: 1 }}
              />
              <Button
                label="Add Spend"
                variant="secondary"
                leftIcon={<Plus size={16} color={colors.primary} />}
                onPress={() => {
                  setSpendAmountText('');
                  setSpendSheetOpen(true);
                }}
              />
            </View>
          ) : (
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
          )}
        </Card>

        {isCard ? (
          <>
            <Card>
              <View style={styles.repayHistoryRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 }}>
                  <Bell
                    size={18}
                    color={
                      settings.notifications.billReminder
                        ? colors.emis
                        : colors.muted
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.bodySemibold, { color: colors.text }]}>
                      Repay Due Notifications
                    </Text>
                    <Text style={[typography.caption, { color: colors.muted }]}>
                      {settings.notifications.billReminder
                        ? loan.outstandingPaise <= 0
                          ? 'Card due is ₹0 — reminders pause until next spend'
                          : due.status === 'paid'
                            ? `This month settled • Next reminders armed for Day ${loan.dueDay}`
                            : `3 days before, 1 day before & on Day ${loan.dueDay}`
                        : 'Bill & credit card reminders are currently off'}
                    </Text>
                  </View>
                </View>
                {!settings.notifications.billReminder ? (
                  <Button
                    label="Enable"
                    variant="secondary"
                    onPress={async () => {
                      await requestNotificationPermissions();
                      await updateSettings({
                        notifications: {
                          ...settings.notifications,
                          billReminder: true,
                        },
                      });
                      setToast('Enabled credit card repay notifications');
                    }}
                  />
                ) : null}
              </View>
            </Card>

            <Card>
              <View style={styles.scheduleHeader}>
                <Text style={[typography.heading, { color: colors.text }]}>
                  Repayment History
                </Text>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  {cardHistory.length} recorded
                </Text>
              </View>

            {cardHistory.length > 0 ? (
              <View style={{ marginTop: spacing.md }}>
                {cardHistory.map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.repayHistoryRow,
                      {
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                        paddingVertical: spacing.sm,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.bodySemibold, { color: colors.text }]}>
                        {formatDisplayDate(item.date)}
                      </Text>
                      <Text style={[typography.caption, { color: colors.muted }]}>
                        {(item.mode ?? 'repay').toUpperCase()}
                        {item.note ? ` • ${item.note}` : ''}
                      </Text>
                    </View>
                    <AmountText
                      amountPaise={item.amountPaise}
                      variant="bodySemibold"
                      color={colors.success}
                    />
                  </View>
                ))}
              </View>
            ) : (
              <Text
                style={[
                  typography.body,
                  { color: colors.muted, marginTop: spacing.md },
                ]}
              >
                No repayments logged yet. Tap Record Repayment above to log an amount and repay date.
              </Text>
            )}
          </Card>
        </>
        ) : (
          /* Amortization Schedule */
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
        )}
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

      <BottomSheet
        visible={spendSheetOpen}
        onClose={() => setSpendSheetOpen(false)}
        title={`Add Spend to ${loan.name}`}
        subtitle="Increases currently allocated / used card balance"
      >
        <Text style={[typography.caption, { color: colors.muted }]}>
          SPEND / BILL AMOUNT (₹)
        </Text>
        <TextInput
          value={spendAmountText}
          onChangeText={(t) => setSpendAmountText(t.replace(/[^0-9.]/g, ''))}
          keyboardType="decimal-pad"
          placeholder="2500"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Credit card spend amount"
          style={[
            typography.heading,
            tabularNums,
            {
              height: 46,
              color: colors.text,
              backgroundColor: colors.surfaceElevated,
              borderRadius: radii.chip,
              marginTop: spacing.xs,
              paddingHorizontal: spacing.md,
            },
          ]}
        />
        <View style={{ marginTop: spacing.lg }}>
          <Button
            label="Add to Card Used Balance"
            fullWidth
            onPress={async () => {
              const paise = parseRupeeInputToPaise(spendAmountText);
              if (!paise || paise <= 0) return;
              await addCreditCardSpend({ loanId: loan.id, amountPaise: paise });
              setSpendSheetOpen(false);
              setToast(`Added ${formatCurrency(paise)} to ${loan.name}`);
            }}
          />
        </View>
      </BottomSheet>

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
  cardActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  repayHistoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
});

