import { FlashList } from '@shopify/flash-list';
import * as Haptics from 'expo-haptics';
import { Stack } from 'expo-router';
import { Plus, Repeat, Search, X } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountText,
  Button,
  Chip,
  EmptyState,
  Snackbar,
} from '@/components';
import {
  QuickAddExpenseSheet,
  RecurringExpensesSheet,
  SwipeableExpenseRow,
} from '@/features/expenses';
import {
  DayGroupedExpenseItem,
  ExpenseDateRange,
  filterExpenses,
  groupExpensesByDay,
} from '@/lib/calculations';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Expense } from '@/types';

const DATE_RANGES: { label: string; value: ExpenseDateRange }[] = [
  { label: 'All', value: 'all' },
  { label: 'This Month', value: 'this_month' },
  { label: '7 Days', value: '7d' },
  { label: '30 Days', value: '30d' },
];

export default function ExpensesScreen() {
  const { colors, typography, spacing, radii, minTouchTarget } = useAppTheme();

  const buckets = useFinanceStore((s) => s.buckets);
  const categories = useFinanceStore((s) => s.categories);
  const expenses = useFinanceStore((s) => s.expenses);
  const deleteExpense = useFinanceStore((s) => s.deleteExpense);
  const restoreExpense = useFinanceStore((s) => s.restoreExpense);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBucketId, setSelectedBucketId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    null
  );
  const [dateRange, setDateRange] = useState<ExpenseDateRange>('all');
  const [onlyVehicle, setOnlyVehicle] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(60);

  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [recurringSheetOpen, setRecurringSheetOpen] = useState(false);

  const [deletedBackup, setDeletedBackup] = useState<Expense | null>(null);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const bucketMap = useMemo(
    () => new Map(buckets.map((b) => [b.id, b])),
    [buckets]
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const filteredExpenses = useMemo(
    () =>
      filterExpenses(expenses, categories, buckets, {
        searchQuery,
        bucketId: selectedBucketId,
        categoryId: selectedCategoryId,
        dateRange,
        onlyVehicleCosts: onlyVehicle,
      }),
    [
      expenses,
      categories,
      buckets,
      searchQuery,
      selectedBucketId,
      selectedCategoryId,
      dateRange,
      onlyVehicle,
    ]
  );

  const pagedExpenses = useMemo(
    () => filteredExpenses.slice(0, visibleLimit),
    [filteredExpenses, visibleLimit]
  );

  const groupedRows = useMemo(
    () => groupExpensesByDay(pagedExpenses),
    [pagedExpenses]
  );

  const hasMoreExpenses = filteredExpenses.length > pagedExpenses.length;

  const availableCategories = useMemo(
    () =>
      selectedBucketId
        ? categories.filter((c) => c.bucketId === selectedBucketId)
        : [],
    [categories, selectedBucketId]
  );

  const handleDelete = useCallback(
    async (expenseId: string) => {
      const removed = await deleteExpense(expenseId);
      if (removed) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        setDeletedBackup(removed);
        setSnackbarMessage('Expense deleted');
      }
    },
    [deleteExpense]
  );

  const handleUndoDelete = useCallback(async () => {
    if (!deletedBackup) return;
    await restoreExpense(deletedBackup);
    setDeletedBackup(null);
  }, [deletedBackup, restoreExpense]);

  const handleEdit = useCallback((expense: Expense) => {
    setEditingExpense(expense);
    setAddSheetOpen(true);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: DayGroupedExpenseItem }) => {
      if (item.type === 'header') {
        return (
          <View
            style={[
              styles.dayHeader,
              {
                backgroundColor: colors.background,
                paddingHorizontal: spacing.xl,
                paddingVertical: spacing.sm,
              },
            ]}
          >
            <Text style={[typography.caption, { color: colors.muted }]}>
              {item.label.toUpperCase()}
            </Text>
            <AmountText
              amountPaise={item.totalPaise}
              variant="caption"
              color={colors.muted}
            />
          </View>
        );
      }

      const exp = item.expense;
      const bucket = bucketMap.get(exp.bucketId);
      const category = categoryMap.get(exp.categoryId);

      return (
        <SwipeableExpenseRow
          expense={exp}
          categoryName={category?.name ?? 'Expense'}
          categoryIcon={category?.icon ?? 'wallet'}
          bucketName={bucket?.name ?? 'Bucket'}
          bucketColor={bucket?.color ?? colors.primary}
          onEdit={handleEdit}
          onDelete={(id) => void handleDelete(id)}
        />
      );
    },
    [bucketMap, categoryMap, colors, typography, spacing, handleEdit, handleDelete]
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Expenses',
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable
                onPress={() => setRecurringSheetOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Recurring expenses"
                style={[
                  styles.headerBtn,
                  {
                    minWidth: minTouchTarget,
                    minHeight: minTouchTarget,
                  },
                ]}
              >
                <Repeat size={20} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => {
                  setEditingExpense(null);
                  setAddSheetOpen(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Add expense"
                style={[
                  styles.headerBtn,
                  {
                    minWidth: minTouchTarget,
                    minHeight: minTouchTarget,
                  },
                ]}
              >
                <Plus size={22} color={colors.primary} />
              </Pressable>
            </View>
          ),
        }}
      />

      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* Search & Filters */}
        <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.sm }}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.card,
                borderRadius: radii.chip,
                borderColor: colors.border,
                borderWidth: 1,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Search size={18} color={colors.muted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search note, category, or bucket..."
              placeholderTextColor={colors.muted}
              accessibilityLabel="Search expenses"
              style={[
                typography.body,
                styles.searchInput,
                { color: colors.text },
              ]}
            />
            {searchQuery ? (
              <Pressable
                onPress={() => setSearchQuery('')}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <X size={16} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.filterRow, { paddingTop: spacing.sm }]}
          >
            {DATE_RANGES.map((dr) => (
              <Chip
                key={dr.value}
                label={dr.label}
                selected={dateRange === dr.value}
                onPress={() => setDateRange(dr.value)}
              />
            ))}
            <Chip
              label="Vehicle Costs"
              selected={onlyVehicle}
              onPress={() => setOnlyVehicle((v) => !v)}
            />
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[
              styles.filterRow,
              { paddingTop: spacing.xs, paddingBottom: spacing.sm },
            ]}
          >
            <Chip
              label="All Buckets"
              selected={selectedBucketId === null}
              onPress={() => {
                setSelectedBucketId(null);
                setSelectedCategoryId(null);
              }}
            />
            {buckets.map((b) => (
              <Chip
                key={b.id}
                label={b.name}
                selected={selectedBucketId === b.id}
                accentColor={b.color}
                onPress={() => {
                  setSelectedBucketId((prev) => (prev === b.id ? null : b.id));
                  setSelectedCategoryId(null);
                }}
              />
            ))}
          </ScrollView>

          {availableCategories.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[
                styles.filterRow,
                { paddingBottom: spacing.sm },
              ]}
            >
              {availableCategories.map((cat) => (
                <Chip
                  key={cat.id}
                  label={cat.name}
                  selected={selectedCategoryId === cat.id}
                  onPress={() =>
                    setSelectedCategoryId((prev) =>
                      prev === cat.id ? null : cat.id
                    )
                  }
                />
              ))}
            </ScrollView>
          ) : null}
        </View>

        {groupedRows.length > 0 ? (
          <FlashList
            data={groupedRows}
            keyExtractor={(item) => item.id}
            getItemType={(item) => item.type}
            renderItem={renderItem}
            contentContainerStyle={{ paddingBottom: 100 }}
            ListFooterComponent={
              hasMoreExpenses ? (
                <View style={{ padding: spacing.xl }}>
                  <Button
                    label={`Load older (${filteredExpenses.length - pagedExpenses.length} remaining)`}
                    variant="secondary"
                    fullWidth
                    onPress={() => setVisibleLimit((prev) => prev + 60)}
                  />
                </View>
              ) : null
            }
          />
        ) : (
          <View style={styles.emptyWrapper}>
            <EmptyState
              title="No matching expenses"
              description="Try clearing filters or log a new expense in under 5 seconds."
              actionLabel="Add expense"
              onAction={() => {
                setEditingExpense(null);
                setAddSheetOpen(true);
              }}
            />
          </View>
        )}
      </View>

      <QuickAddExpenseSheet
        visible={addSheetOpen}
        onClose={() => {
          setAddSheetOpen(false);
          setEditingExpense(null);
        }}
        editingExpense={editingExpense}
        onSaved={(msg) => {
          setDeletedBackup(null);
          setSnackbarMessage(msg);
        }}
      />

      <RecurringExpensesSheet
        visible={recurringSheetOpen}
        onClose={() => setRecurringSheetOpen(false)}
        onChanged={(msg) => {
          setDeletedBackup(null);
          setSnackbarMessage(msg);
        }}
      />

      <Snackbar
        visible={snackbarMessage !== null}
        message={snackbarMessage ?? ''}
        actionLabel={deletedBackup ? 'Undo' : undefined}
        onAction={deletedBackup ? () => void handleUndoDelete() : undefined}
        onDismiss={() => {
          setSnackbarMessage(null);
          setDeletedBackup(null);
        }}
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
  headerBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    padding: 0,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emptyWrapper: {
    flex: 1,
    justifyContent: 'center',
  },
});

