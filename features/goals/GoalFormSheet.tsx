import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountText,
  BottomSheet,
  Button,
  Card,
  Chip,
  ToggleRow,
} from '@/components';
import { DEFAULT_INDIA_INFLATION_PERCENT } from '@/lib/api';
import { calculateInflationAdjustedGoal } from '@/lib/calculations';
import {
  paiseToRupees,
  parseRupeeInputToPaise,
  resolveChipPresetText,
  toISODateString,
} from '@/lib/formatters';
import { AppIcon } from '@/lib/icons';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Goal, GoalPriority } from '@/types';

interface GoalFormSheetProps {
  visible: boolean;
  onClose: () => void;
  editingGoal?: Goal | null;
  defaultInflationRatePercent?: number;
  onSaved?: (goalName: string) => void;
}

const GOAL_ICONS = [
  'target',
  'shield-check',
  'laptop',
  'plane',
  'car',
  'home',
  'graduation-cap',
  'smartphone',
  'heart-pulse',
  'gift',
] as const;

const GOAL_ICON_PRESET_NAMES: Partial<Record<(typeof GOAL_ICONS)[number], string>> = {
  target: '',
  'shield-check': 'Emergency Fund',
  laptop: 'Laptop',
  plane: 'Travel / Vacation',
  car: 'Car / Bike',
  home: 'Home',
  'graduation-cap': 'Education',
  smartphone: 'Mobile / Phone',
  'heart-pulse': 'Health Fund',
  gift: 'Gift',
};

const PRIORITIES: { label: string; value: GoalPriority }[] = [
  { label: 'High', value: 'high' },
  { label: 'Medium', value: 'medium' },
  { label: 'Low', value: 'low' },
];

const DEADLINE_PRESETS: { label: string; months: number }[] = [
  { label: '+6m', months: 6 },
  { label: '+1y', months: 12 },
  { label: '+2y', months: 24 },
  { label: '+3y', months: 36 },
  { label: '+5y', months: 60 },
];

function addMonthsISO(months: number): string {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return toISODateString(date);
}

export function GoalFormSheet({
  visible,
  onClose,
  editingGoal,
  defaultInflationRatePercent = DEFAULT_INDIA_INFLATION_PERCENT,
  onSaved,
}: GoalFormSheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();
  const upsertGoal = useFinanceStore((s) => s.upsertGoal);

  const [name, setName] = useState('');
  const [icon, setIcon] = useState<string>('target');
  const [targetRupees, setTargetRupees] = useState('');
  const [savedRupees, setSavedRupees] = useState('');
  const [deadline, setDeadline] = useState(() => addMonthsISO(12));
  const [priority, setPriority] = useState<GoalPriority>('medium');
  const [inflationEnabled, setInflationEnabled] = useState(true);
  const [inflationRateInput, setInflationRateInput] = useState(
    String(defaultInflationRatePercent)
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (editingGoal) {
      setName(editingGoal.name);
      setIcon(editingGoal.icon);
      setTargetRupees(String(Math.round(paiseToRupees(editingGoal.targetPaise))));
      setSavedRupees(String(Math.round(paiseToRupees(editingGoal.savedPaise))));
      setDeadline(editingGoal.deadline);
      setPriority(editingGoal.priority);
      setInflationEnabled(Boolean(editingGoal.inflationEnabled));
      setInflationRateInput(
        String(
          editingGoal.customInflationRatePercent ?? defaultInflationRatePercent
        )
      );
    } else {
      setName('');
      setIcon('target');
      setTargetRupees('');
      setSavedRupees('0');
      setDeadline(addMonthsISO(12));
      setPriority('medium');
      setInflationEnabled(true);
      setInflationRateInput(String(defaultInflationRatePercent));
    }
  }, [visible, editingGoal, defaultInflationRatePercent]);

  const now = useMemo(() => new Date(), []);

  const preview = useMemo(() => {
    const parsedTarget = parseRupeeInputToPaise(targetRupees) ?? 0;
    const parsedSaved = parseRupeeInputToPaise(savedRupees || '0') ?? 0;
    const parsedRate = Number.parseFloat(inflationRateInput);
    const rate =
      Number.isFinite(parsedRate) && parsedRate >= 0
        ? Math.min(50, parsedRate)
        : defaultInflationRatePercent;

    return calculateInflationAdjustedGoal({
      targetPaise: parsedTarget,
      savedPaise: parsedSaved,
      deadlineIso: deadline,
      inflationEnabled,
      annualInflationPercent: rate,
      now,
    });
  }, [
    targetRupees,
    savedRupees,
    deadline,
    inflationEnabled,
    inflationRateInput,
    defaultInflationRatePercent,
    now,
  ]);

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter a name for your goal');
      return;
    }

    const targetPaise = parseRupeeInputToPaise(targetRupees);
    if (!targetPaise || targetPaise <= 0) {
      setError('Enter a valid positive target amount');
      return;
    }

    const savedPaise = savedRupees.trim()
      ? parseRupeeInputToPaise(savedRupees)
      : 0;
    if (savedPaise === null || savedPaise < 0) {
      setError('Saved amount cannot be negative');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline.trim()) || Number.isNaN(Date.parse(deadline.trim()))) {
      setError('Enter a valid deadline date (YYYY-MM-DD)');
      return;
    }

    const parsedRate = Number.parseFloat(inflationRateInput);
    const cleanRate =
      Number.isFinite(parsedRate) && parsedRate >= 0
        ? Math.round(Math.min(50, parsedRate) * 100) / 100
        : undefined;

    const goal: Goal = {
      id: editingGoal?.id ?? `goal-${Date.now()}`,
      name: cleanName,
      icon,
      targetPaise,
      savedPaise,
      deadline: deadline.trim(),
      priority,
      isEmergencyFund: editingGoal?.isEmergencyFund,
      inflationEnabled,
      customInflationRatePercent: cleanRate,
      isCompleted: savedPaise >= targetPaise,
      completedAt:
        savedPaise >= targetPaise
          ? editingGoal?.completedAt ?? new Date().toISOString()
          : undefined,
      createdAt: editingGoal?.createdAt ?? new Date().toISOString(),
    };

    await upsertGoal(goal);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaved?.(cleanName);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={editingGoal ? 'Edit Goal' : 'New Financial Goal'}
      subtitle="Inflation-aware target and monthly savings plan"
    >
      <View style={{ gap: spacing.md }}>
        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Goal Name
          </Text>
          <TextInput
            value={name}
            onChangeText={(text) => {
              setName(text);
              setError(null);
            }}
            placeholder="e.g. New Laptop, Goa Trip, Higher Studies"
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

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Icon
          </Text>
          <View style={[styles.iconGrid, { marginTop: 6 }]}>
            {GOAL_ICONS.map((item) => {
              const selected = icon === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => {
                    setIcon(item);
                    if (!editingGoal) {
                      setName((prev) =>
                        resolveChipPresetText({
                          currentText: prev,
                          selectedKey: item,
                          presetLabels: GOAL_ICON_PRESET_NAMES,
                        })
                      );
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${item} icon`}
                  style={[
                    styles.iconBtn,
                    {
                      borderRadius: radii.chip,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected
                        ? colors.primarySoft
                        : colors.surfaceElevated,
                    },
                  ]}
                >
                  <AppIcon
                    name={item}
                    size={18}
                    color={selected ? colors.primary : colors.text}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.rowTwo}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Target Today (₹)
            </Text>
            <TextInput
              value={targetRupees}
              onChangeText={(text) => {
                setTargetRupees(text.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="numeric"
              placeholder="45000"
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

          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Already Saved (₹)
            </Text>
            <TextInput
              value={savedRupees}
              onChangeText={(text) => {
                setSavedRupees(text.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="numeric"
              placeholder="0"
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
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Target Deadline (YYYY-MM-DD)
          </Text>
          <View style={[styles.chipRow, { marginTop: 6 }]}>
            {DEADLINE_PRESETS.map((preset) => (
              <Chip
                key={preset.label}
                label={preset.label}
                onPress={() => {
                  setDeadline(addMonthsISO(preset.months));
                  setError(null);
                }}
              />
            ))}
          </View>
          <TextInput
            value={deadline}
            onChangeText={(text) => {
              setDeadline(text);
              setError(null);
            }}
            placeholder="2027-12-31"
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              typography.bodyMedium,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: 8,
              },
            ]}
          />
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Funding Priority
          </Text>
          <View style={[styles.chipRow, { marginTop: 6 }]}>
            {PRIORITIES.map((p) => (
              <Chip
                key={p.value}
                label={p.label}
                selected={priority === p.value}
                onPress={() => setPriority(p.value)}
              />
            ))}
          </View>
        </View>

        <Card tinted>
          <ToggleRow
            title="Inflation-adjusted target"
            subtitle="Project estimated future price at your deadline"
            value={inflationEnabled}
            onValueChange={setInflationEnabled}
          />

          {inflationEnabled ? (
            <View style={{ marginTop: spacing.md }}>
              <View style={styles.rateRow}>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Expected inflation (% p.a.)
                </Text>
                <Pressable
                  onPress={() =>
                    setInflationRateInput(String(defaultInflationRatePercent))
                  }
                >
                  <Text style={[typography.caption, { color: colors.primary }]}>
                    Use {defaultInflationRatePercent}% CPI avg
                  </Text>
                </Pressable>
              </View>
              <TextInput
                value={inflationRateInput}
                onChangeText={(text) =>
                  setInflationRateInput(text.replace(/[^0-9.]/g, ''))
                }
                keyboardType="decimal-pad"
                placeholder="6.0"
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  typography.bodyMedium,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: colors.background,
                    borderRadius: radii.chip,
                    marginTop: 6,
                  },
                ]}
              />
            </View>
          ) : null}

          {preview.targetTodayPaise > 0 ? (
            <View style={[styles.previewRow, { marginTop: spacing.md }]}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  {inflationEnabled ? 'Est. deadline cost' : 'Goal target'}
                </Text>
                <AmountText
                  amountPaise={preview.futureTargetPaise}
                  variant="bodySemibold"
                  color={colors.text}
                />
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Required monthly
                </Text>
                <AmountText
                  amountPaise={preview.adjustedMonthlySavingPaise}
                  variant="bodySemibold"
                  color={colors.primary}
                />
              </View>
            </View>
          ) : null}
        </Card>

        {error ? (
          <Text style={[typography.caption, { color: colors.danger }]}>
            {error}
          </Text>
        ) : null}

        <Button
          label={editingGoal ? 'Save Changes' : 'Create Goal'}
          onPress={() => void handleSave()}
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
  rowTwo: {
    flexDirection: 'row',
    gap: 10,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
