import { Landmark } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import referenceRates from '@/assets/reference-rates.json';
import { AmountText, Card, Chip, SegmentedControl } from '@/components';
import { calculateFdMaturity, calculateRdMaturity } from '@/lib/calculations';
import { parseRupeeInputToPaise } from '@/lib/formatters';
import { useAppTheme } from '@/theme';

type DepositMode = 'fd' | 'rd' | 'ppf';

export function DepositCalculatorsSection() {
  const { colors, typography, spacing, radii } = useAppTheme();

  const [mode, setMode] = useState<DepositMode>('fd');
  const [amountRupees, setAmountRupees] = useState('50000');
  const [rateInput, setRateInput] = useState(
    String(referenceRates.fdRates[0]?.ratePercent ?? 6.8)
  );
  const [tenureMonths, setTenureMonths] = useState('24');

  const handleChangeMode = (next: DepositMode) => {
    setMode(next);
    if (next === 'fd') {
      setAmountRupees('50000');
      setRateInput(String(referenceRates.fdRates[0]?.ratePercent ?? 6.8));
      setTenureMonths('24');
    } else if (next === 'rd') {
      setAmountRupees('5000');
      setRateInput(String(referenceRates.rdRates[0]?.ratePercent ?? 6.7));
      setTenureMonths('24');
    } else {
      setAmountRupees('5000');
      setRateInput(String(referenceRates.ppf.ratePercent));
      setTenureMonths('180'); // 15-year standard PPF tenure
    }
  };

  const result = useMemo(() => {
    const amountP = parseRupeeInputToPaise(amountRupees) ?? 0;
    const rate = Number.parseFloat(rateInput) || 0;
    const months = Number.parseInt(tenureMonths, 10) || 0;

    if (mode === 'fd') {
      return calculateFdMaturity({
        principalPaise: amountP,
        annualRatePercent: rate,
        tenureMonths: months,
      });
    }
    return calculateRdMaturity({
      monthlyDepositPaise: amountP,
      annualRatePercent: rate,
      tenureMonths: months,
    });
  }, [mode, amountRupees, rateInput, tenureMonths]);

  return (
    <View style={{ gap: spacing.md }}>
      <SegmentedControl<DepositMode>
        value={mode}
        onChange={handleChangeMode}
        options={[
          { label: 'Bank FD', value: 'fd' },
          { label: 'Bank RD', value: 'rd' },
          { label: 'PPF (15Y)', value: 'ppf' },
        ]}
      />

      <Card glass>
        <View style={styles.headerRow}>
          <Landmark size={18} color={colors.success} />
          <Text
            style={[typography.heading, { color: colors.text, marginLeft: 8 }]}
          >
            {mode === 'fd'
              ? 'Fixed Deposit Calculator'
              : mode === 'rd'
              ? 'Recurring Deposit Calculator'
              : 'PPF Wealth Calculator'}
          </Text>
        </View>

        {mode !== 'ppf' ? (
          <View style={{ marginTop: spacing.md }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Reference Bank Presets (as of {referenceRates.lastUpdated})
            </Text>
            <View style={[styles.chipRow, { marginTop: 6 }]}>
              {(mode === 'fd'
                ? referenceRates.fdRates
                : referenceRates.rdRates
              ).map((item) => (
                <Chip
                  key={item.id}
                  label={`${item.institution.split(' ')[0]} ${item.ratePercent}%`}
                  selected={rateInput === String(item.ratePercent)}
                  onPress={() => setRateInput(String(item.ratePercent))}
                />
              ))}
            </View>
          </View>
        ) : null}

        <View style={[styles.inputsRow, { marginTop: spacing.md }]}>
          <View style={{ flex: 1.2 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              {mode === 'fd' ? 'Principal (₹)' : 'Monthly Deposit (₹)'}
            </Text>
            <TextInput
              value={amountRupees}
              onChangeText={(t) => setAmountRupees(t.replace(/[^0-9.]/g, ''))}
              keyboardType="numeric"
              style={[
                styles.input,
                typography.bodySemibold,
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

          <View style={{ flex: 0.9 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Rate (% p.a.)
            </Text>
            <TextInput
              value={rateInput}
              onChangeText={(t) => setRateInput(t.replace(/[^0-9.]/g, ''))}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                typography.bodySemibold,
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

          <View style={{ flex: 0.9 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Months
            </Text>
            <TextInput
              value={tenureMonths}
              onChangeText={(t) => setTenureMonths(t.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              style={[
                styles.input,
                typography.bodySemibold,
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

        <View style={[styles.metricsGrid, { marginTop: spacing.lg }]}>
          <View style={styles.metricCol}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Total Deposited
            </Text>
            <AmountText
              amountPaise={result.totalDepositedPaise}
              variant="heading"
              color={colors.text}
            />
          </View>
          <View style={[styles.metricCol, { alignItems: 'flex-end' }]}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Est. Maturity Value
            </Text>
            <AmountText
              amountPaise={result.maturityAmountPaise}
              variant="title"
              color={colors.success}
            />
          </View>
        </View>

        <Text
          style={[
            typography.caption,
            { color: colors.periwinkle, marginTop: spacing.sm },
          ]}
        >
          Interest earned:{' '}
          <AmountText
            amountPaise={result.interestEarnedPaise}
            variant="bodySemibold"
            color={colors.periwinkle}
          />
        </Text>

        <Text
          style={[
            typography.caption,
            { color: colors.muted, marginTop: spacing.md, fontSize: 11 },
          ]}
        >
          Reference rates updated {referenceRates.lastUpdated}.{' '}
          {referenceRates.note}
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  inputsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  metricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  metricCol: {
    flex: 1,
  },
});

