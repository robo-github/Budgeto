import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { AmountText, BottomSheet, Button, Card, Chip } from '@/components';
import { computeTradeRealizedPnlPaise } from '@/lib/calculations';
import {
  paiseToRupees,
  parseRupeeInputToPaise,
  toISODateString,
} from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import {
  TradeEntry,
  TradeInstrument,
  TradeSide,
  TradeTag,
} from '@/types';

interface AddTradeSheetProps {
  visible: boolean;
  onClose: () => void;
  editingTrade?: TradeEntry | null;
  onSaved?: (trade: TradeEntry) => void;
}

const INSTRUMENTS: { label: string; value: TradeInstrument }[] = [
  { label: 'Stock', value: 'stock' },
  { label: 'F&O', value: 'fno' },
  { label: 'Crypto', value: 'crypto' },
  { label: 'Other', value: 'other' },
];

const TAGS: { label: string; value: TradeTag }[] = [
  { label: 'Intraday', value: 'intraday' },
  { label: 'Swing', value: 'swing' },
  { label: 'Long-term', value: 'long_term' },
];

export function AddTradeSheet({
  visible,
  onClose,
  editingTrade,
  onSaved,
}: AddTradeSheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();
  const upsertTrade = useFinanceStore((s) => s.upsertTrade);

  const [symbol, setSymbol] = useState('');
  const [date, setDate] = useState(() => toISODateString(new Date()));
  const [instrument, setInstrument] = useState<TradeInstrument>('stock');
  const [side, setSide] = useState<TradeSide>('buy');
  const [tag, setTag] = useState<TradeTag>('intraday');
  const [quantity, setQuantity] = useState('1');
  const [entryPrice, setEntryPrice] = useState('');
  const [exitPrice, setExitPrice] = useState('');
  const [charges, setCharges] = useState('20');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    if (editingTrade) {
      setSymbol(editingTrade.symbol);
      setDate(editingTrade.date);
      setInstrument(editingTrade.instrument);
      setSide(editingTrade.side);
      setTag(editingTrade.tag);
      setQuantity(String(editingTrade.quantity));
      setEntryPrice(String(paiseToRupees(editingTrade.entryPricePaise)));
      setExitPrice(String(paiseToRupees(editingTrade.exitPricePaise)));
      setCharges(String(paiseToRupees(editingTrade.chargesPaise)));
      setNotes(editingTrade.notes ?? '');
    } else {
      setSymbol('');
      setDate(toISODateString(new Date()));
      setInstrument('stock');
      setSide('buy');
      setTag('intraday');
      setQuantity('1');
      setEntryPrice('');
      setExitPrice('');
      setCharges('20');
      setNotes('');
    }
  }, [visible, editingTrade]);

  const previewPnlPaise = useMemo(() => {
    const qty = Number.parseFloat(quantity) || 0;
    const entryP = parseRupeeInputToPaise(entryPrice) ?? 0;
    const exitP = parseRupeeInputToPaise(exitPrice) ?? 0;
    const chgP = parseRupeeInputToPaise(charges || '0') ?? 0;
    if (qty <= 0 || entryP <= 0 || exitP <= 0) return null;
    return computeTradeRealizedPnlPaise({
      side,
      quantity: qty,
      entryPricePaise: entryP,
      exitPricePaise: exitP,
      chargesPaise: chgP,
    });
  }, [quantity, entryPrice, exitPrice, charges, side]);

  const handleSave = async () => {
    const cleanSymbol = symbol.trim().toUpperCase() || 'TRADE';
    const qty = Number.parseFloat(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      setError('Enter a valid positive quantity');
      return;
    }

    const entryP = parseRupeeInputToPaise(entryPrice);
    const exitP = parseRupeeInputToPaise(exitPrice);
    if (!entryP || entryP <= 0 || !exitP || exitP <= 0) {
      setError('Enter positive entry and exit prices');
      return;
    }

    const chgP = charges.trim() ? parseRupeeInputToPaise(charges) : 0;
    if (chgP === null || chgP < 0) {
      setError('Charges cannot be negative');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
      setError('Enter date in YYYY-MM-DD format');
      return;
    }

    const realizedPnlPaise = computeTradeRealizedPnlPaise({
      side,
      quantity: qty,
      entryPricePaise: entryP,
      exitPricePaise: exitP,
      chargesPaise: chgP,
    });

    const entry: TradeEntry = {
      id: editingTrade?.id ?? `trade-${Date.now()}`,
      date: date.trim(),
      instrument,
      symbol: cleanSymbol,
      side,
      quantity: qty,
      entryPricePaise: entryP,
      exitPricePaise: exitP,
      chargesPaise: chgP,
      realizedPnlPaise,
      tag,
      notes: notes.trim() || undefined,
      createdAt: editingTrade?.createdAt ?? new Date().toISOString(),
    };

    await upsertTrade(entry);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaved?.(entry);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={editingTrade ? 'Edit Trade' : 'Log Closed Trade'}
      subtitle="Realized P&L automatically deducts brokerage & taxes"
    >
      <View style={{ gap: spacing.md }}>
        <View style={styles.rowTwo}>
          <View style={{ flex: 1.4 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Symbol / Contract
            </Text>
            <TextInput
              value={symbol}
              onChangeText={(t) => {
                setSymbol(t);
                setError(null);
              }}
              placeholder="NIFTY / RELIANCE"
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
              Date
            </Text>
            <TextInput
              value={date}
              onChangeText={(t) => {
                setDate(t);
                setError(null);
              }}
              placeholder="2026-12-02"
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
            Instrument
          </Text>
          <View style={[styles.chipRow, { marginTop: 6 }]}>
            {INSTRUMENTS.map((opt) => (
              <Chip
                key={opt.value}
                label={opt.label}
                selected={instrument === opt.value}
                onPress={() => setInstrument(opt.value)}
              />
            ))}
          </View>
        </View>

        <View style={styles.rowTwo}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Direction
            </Text>
            <View style={[styles.chipRow, { marginTop: 6 }]}>
              <Chip
                label="Buy (Long)"
                selected={side === 'buy'}
                accentColor={colors.success}
                onPress={() => setSide('buy')}
              />
              <Chip
                label="Sell (Short)"
                selected={side === 'sell'}
                accentColor={colors.danger}
                onPress={() => setSide('sell')}
              />
            </View>
          </View>
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Trade Tag
          </Text>
          <View style={[styles.chipRow, { marginTop: 6 }]}>
            {TAGS.map((t) => (
              <Chip
                key={t.value}
                label={t.label}
                selected={tag === t.value}
                onPress={() => setTag(t.value)}
              />
            ))}
          </View>
        </View>

        <View style={styles.rowTwo}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Entry Price (₹)
            </Text>
            <TextInput
              value={entryPrice}
              onChangeText={(t) => {
                setEntryPrice(t.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="decimal-pad"
              placeholder="100"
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
              Exit Price (₹)
            </Text>
            <TextInput
              value={exitPrice}
              onChangeText={(t) => {
                setExitPrice(t.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="decimal-pad"
              placeholder="112"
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
              Quantity
            </Text>
            <TextInput
              value={quantity}
              onChangeText={(t) => {
                setQuantity(t.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="decimal-pad"
              placeholder="50"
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
              Brokerage & Charges (₹)
            </Text>
            <TextInput
              value={charges}
              onChangeText={(t) => {
                setCharges(t.replace(/[^0-9.]/g, ''));
                setError(null);
              }}
              keyboardType="decimal-pad"
              placeholder="40"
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
            Notes / Lesson (optional)
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Followed setup or entered too early?"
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

        {previewPnlPaise !== null ? (
          <Card tinted>
            <View style={styles.previewRow}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Net Realized P&L
              </Text>
              <AmountText
                amountPaise={previewPnlPaise}
                showPlusSign
                variant="heading"
                color={previewPnlPaise >= 0 ? colors.success : colors.danger}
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
          label={editingTrade ? 'Update Trade' : 'Save Trade'}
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

