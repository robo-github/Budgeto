import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { AmountText, BottomSheet, Button, Card, Chip } from '@/components';
import { HOLDING_TYPE_META } from '@/lib/calculations';
import { paiseToRupees, parseRupeeInputToPaise } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Holding, HoldingType } from '@/types';

interface AddHoldingSheetProps {
  visible: boolean;
  onClose: () => void;
  editingHolding?: Holding | null;
  onSaved?: (holding: Holding) => void;
}

const HOLDING_TYPES: HoldingType[] = [
  'mutual_fund_sip',
  'stock',
  'fd',
  'rd',
  'gold',
  'ppf',
];

export function AddHoldingSheet({
  visible,
  onClose,
  editingHolding,
  onSaved,
}: AddHoldingSheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();
  const upsertHolding = useFinanceStore((s) => s.upsertHolding);

  const [name, setName] = useState('');
  const [type, setType] = useState<HoldingType>('mutual_fund_sip');
  const [invested, setInvested] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [sipDay, setSipDay] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (editingHolding) {
      setName(editingHolding.name);
      setType(editingHolding.type);
      setInvested(String(Math.round(paiseToRupees(editingHolding.investedPaise))));
      setCurrentValue(
        String(Math.round(paiseToRupees(editingHolding.currentValuePaise)))
      );
      setSipDay(
        editingHolding.sipDayOfMonth ? String(editingHolding.sipDayOfMonth) : ''
      );
      setNotes(editingHolding.notes ?? '');
    } else {
      setName('');
      setType('mutual_fund_sip');
      setInvested('');
      setCurrentValue('');
      setSipDay('10');
      setNotes('');
    }
  }, [visible, editingHolding]);

  const investedPaise = parseRupeeInputToPaise(invested) ?? 0;
  const currentPaise =
    parseRupeeInputToPaise(currentValue || invested) ?? investedPaise;
  const gainPaise = currentPaise - investedPaise;

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Enter a name for this holding');
      return;
    }
    const invP = parseRupeeInputToPaise(invested);
    if (!invP || invP <= 0) {
      setError('Enter positive invested amount');
      return;
    }
    const valP = currentValue.trim() ? parseRupeeInputToPaise(currentValue) : invP;
    if (valP === null || valP < 0) {
      setError('Current value cannot be negative');
      return;
    }

    let parsedSipDay: number | undefined;
    if (sipDay.trim()) {
      const d = Number.parseInt(sipDay, 10);
      if (!Number.isFinite(d) || d < 1 || d > 28) {
        setError('SIP day must be between 1 and 28');
        return;
      }
      parsedSipDay = d;
    }

    const holding: Holding = {
      id: editingHolding?.id ?? `holding-${Date.now()}`,
      name: cleanName,
      type,
      investedPaise: invP,
      currentValuePaise: valP,
      schemeCode: editingHolding?.schemeCode,
      units: editingHolding?.units,
      sipDayOfMonth: parsedSipDay,
      notes: notes.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    await upsertHolding(holding);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaved?.(holding);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={editingHolding ? 'Edit Holding' : 'Add Long-Term Investment'}
      subtitle="Educational tracking — no buy or sell recommendations"
    >
      <View style={{ gap: spacing.md }}>
        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Asset Type
          </Text>
          <View style={[styles.chipRow, { marginTop: 6 }]}>
            {HOLDING_TYPES.map((t) => (
              <Chip
                key={t}
                label={HOLDING_TYPE_META[t].label}
                selected={type === t}
                onPress={() => setType(t)}
              />
            ))}
          </View>
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Holding Name
          </Text>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(null);
            }}
            placeholder="e.g. Nifty 50 Index SIP, HDFC FD, Gold ETF"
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

        <View style={styles.rowTwo}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Amount Invested (₹)
            </Text>
            <TextInput
              value={invested}
              onChangeText={(t) => {
                setInvested(t.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="numeric"
              placeholder="25000"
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
              Current Value (₹)
            </Text>
            <TextInput
              value={currentValue}
              onChangeText={(t) => {
                setCurrentValue(t.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="numeric"
              placeholder={invested || '28500'}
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

        <View style={styles.rowTwo}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              SIP Day (1–28, optional)
            </Text>
            <TextInput
              value={sipDay}
              onChangeText={(t) => {
                setSipDay(t.replace(/[^0-9]/g, ''));
                setError(null);
              }}
              keyboardType="number-pad"
              placeholder="10"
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
          <View style={{ flex: 1.4 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Notes (optional)
            </Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Goal link or bank name"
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

        {investedPaise > 0 ? (
          <Card tinted>
            <View style={styles.previewRow}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Unrealized Gain
              </Text>
              <AmountText
                amountPaise={gainPaise}
                showPlusSign
                variant="heading"
                color={gainPaise >= 0 ? colors.success : colors.danger}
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
          label={editingHolding ? 'Save Holding' : 'Add Holding'}
          onPress={() => void handleSave()}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  rowTwo: {
    flexDirection: 'row',
    gap: 10,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});

