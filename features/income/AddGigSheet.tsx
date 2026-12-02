import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountText,
  BottomSheet,
  Button,
  Card,
  Chip,
  ToggleRow,
} from '@/components';
import { calculateGigEntryNetPaise } from '@/lib/calculations';
import { GIG_PLATFORMS } from '@/lib/constants';
import { parseRupeeInputToPaise, toISODateString } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

interface AddGigSheetProps {
  visible: boolean;
  onClose: () => void;
  onSaved?: (netPaise: number) => void;
}

export function AddGigSheet({ visible, onClose, onSaved }: AddGigSheetProps) {
  const { colors, typography, tabularNums, spacing, radii } = useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const addGigIncome = useFinanceStore((s) => s.addGigIncome);

  const [date, setDate] = useState(toISODateString(new Date()));
  const [platform, setPlatform] = useState<string>('Swiggy');
  const [customPlatform, setCustomPlatform] = useState('');
  const [earnings, setEarnings] = useState('');
  const [tips, setTips] = useState('');
  const [fuelCost, setFuelCost] = useState('');
  const [hours, setHours] = useState('');
  const [km, setKm] = useState('');
  const [applyTax, setApplyTax] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const earningsPaise = parseRupeeInputToPaise(earnings, { allowZero: true }) ?? 0;
  const tipsPaise = parseRupeeInputToPaise(tips, { allowZero: true }) ?? 0;
  const fuelCostPaise = parseRupeeInputToPaise(fuelCost, { allowZero: true }) ?? 0;
  const hoursNum = Number.parseFloat(hours) || 0;
  const kmNum = Number.parseFloat(km) || 0;

  const netPaise = useMemo(
    () =>
      calculateGigEntryNetPaise({
        platform,
        earningsPaise,
        tipsPaise,
        fuelCostPaise,
        hoursWorked: hoursNum,
        distanceKm: kmNum,
        taxSetAsidePaise: 0,
      }),
    [platform, earningsPaise, tipsPaise, fuelCostPaise, hoursNum, kmNum]
  );

  const perHourPaise =
    hoursNum > 0 ? Math.round(netPaise / hoursNum) : 0;

  const handleSave = async () => {
    if (earningsPaise <= 0) {
      setError('Enter delivery earnings greater than ₹0');
      return;
    }
    const resolvedPlatform =
      platform === 'Other' && customPlatform.trim()
        ? customPlatform.trim()
        : platform;

    setSubmitting(true);
    try {
      await addGigIncome({
        date,
        platform: resolvedPlatform,
        earningsPaise,
        tipsPaise,
        fuelCostPaise,
        hoursWorked: hoursNum,
        distanceKm: kmNum,
        applyTaxSetAside: applyTax,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setEarnings('');
      setTips('');
      setFuelCost('');
      setHours('');
      setKm('');
      setError(null);
      onSaved?.(netPaise);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Log delivery earnings"
      subtitle="Fast-add gig shift — calculates net profit & splits automatically"
    >
      {/* Platform */}
      <Text style={[typography.caption, { color: colors.muted }]}>PLATFORM</Text>
      <View style={[styles.chipRow, { marginTop: spacing.xs }]}>
        {GIG_PLATFORMS.map((p) => (
          <Chip
            key={p}
            label={p}
            selected={platform === p}
            onPress={() => setPlatform(p)}
          />
        ))}
      </View>

      {platform === 'Other' ? (
        <TextInput
          value={customPlatform}
          onChangeText={setCustomPlatform}
          placeholder="Custom platform name"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Custom platform name"
          style={[
            typography.body,
            styles.input,
            {
              color: colors.text,
              backgroundColor: colors.surfaceElevated,
              borderRadius: radii.chip,
              marginTop: spacing.sm,
              paddingHorizontal: spacing.md,
            },
          ]}
        />
      ) : null}

      {/* Earnings & Tips */}
      <View style={[styles.rowGap, { marginTop: spacing.lg }]}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            EARNINGS (₹)
          </Text>
          <TextInput
            value={earnings}
            onChangeText={(t) => {
              setEarnings(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="950"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Delivery earnings in rupees"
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
                borderWidth: error ? 1 : 0,
                borderColor: colors.danger,
              },
            ]}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            TIPS (₹)
          </Text>
          <TextInput
            value={tips}
            onChangeText={(t) => setTips(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Tips in rupees"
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

      {error ? (
        <Text style={[typography.caption, { color: colors.danger, marginTop: 4 }]}>
          {error}
        </Text>
      ) : null}

      {/* Fuel, Hours, Km */}
      <View style={[styles.rowGap, { marginTop: spacing.md }]}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            FUEL (₹)
          </Text>
          <TextInput
            value={fuelCost}
            onChangeText={(t) => setFuelCost(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="150"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Fuel cost in rupees"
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
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            HOURS
          </Text>
          <TextInput
            value={hours}
            onChangeText={(t) => setHours(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="5"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Hours worked"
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
        <View style={{ flex: 1 }}>
          <Text style={[typography.caption, { color: colors.muted }]}>KM</Text>
          <TextInput
            value={km}
            onChangeText={(t) => setKm(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            placeholder="45"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Distance in kilometres"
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

      {/* Date */}
      <View style={{ marginTop: spacing.md }}>
        <Text style={[typography.caption, { color: colors.muted }]}>DATE</Text>
        <TextInput
          value={date}
          onChangeText={setDate}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Shift date"
          style={[
            typography.bodyMedium,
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

      <View style={{ marginTop: spacing.md }}>
        <ToggleRow
          title={`Tax set-aside (${settings.taxSetAsidePercent}%)`}
          subtitle="Gig and trading income may be taxable. Check with a tax professional."
          value={applyTax}
          onValueChange={setApplyTax}
        />
      </View>

      {/* Live net summary */}
      <Card
        style={{
          marginTop: spacing.md,
          backgroundColor: colors.surfaceElevated,
          padding: spacing.lg,
        }}
      >
        <View style={styles.summaryRow}>
          <View>
            <Text style={[typography.caption, { color: colors.muted }]}>
              NET SHIFT PROFIT
            </Text>
            <AmountText
              amountPaise={netPaise}
              variant="title"
              color={colors.success}
            />
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              HOURLY RATE
            </Text>
            <AmountText
              amountPaise={perHourPaise}
              variant="heading"
              color={colors.text}
            />
          </View>
        </View>
      </Card>

      <View style={{ marginTop: spacing.xl }}>
        <Button
          label="Save Shift & Split Net Profit"
          fullWidth
          loading={submitting}
          onPress={handleSave}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    height: 44,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});

