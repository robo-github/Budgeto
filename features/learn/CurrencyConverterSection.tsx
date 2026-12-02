import { ArrowLeftRight, Globe } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiStatusBanner, Card, Chip } from '@/components';
import {
  convertFxAmount,
  FxCurrencyCode,
  FxRatesResult,
  getCurrencyRates,
  SUPPORTED_CURRENCIES,
} from '@/lib/api';
import { formatDisplayDate } from '@/lib/formatters';
import { useAppTheme } from '@/theme';

export function CurrencyConverterSection() {
  const { colors, typography, spacing, radii } = useAppTheme();

  const [amountInput, setAmountInput] = useState('100');
  const [fromCurrency, setFromCurrency] = useState<FxCurrencyCode>('USD');
  const [toCurrency, setToCurrency] = useState<FxCurrencyCode>('INR');
  const [loading, setLoading] = useState(true);
  const [fxResult, setFxResult] = useState<FxRatesResult | null>(null);

  useEffect(() => {
    let active = true;
    void getCurrencyRates().then((res) => {
      if (!active) return;
      setFxResult(res);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleRefresh = useCallback(async () => {
    setLoading(true);
    const res = await getCurrencyRates({ forceRefresh: true });
    setFxResult(res);
    setLoading(false);
  }, []);

  const numericAmount = Number.parseFloat(amountInput) || 0;
  const converted = fxResult?.data
    ? convertFxAmount(numericAmount, fromCurrency, toCurrency, fxResult.data)
    : null;

  const targetMeta = SUPPORTED_CURRENCIES.find((c) => c.code === toCurrency);
  const bannerStatus =
    fxResult?.status === 'unavailable' ? 'fallback' : fxResult?.status;

  return (
    <View style={{ gap: spacing.md }}>
      <ApiStatusBanner
        loading={loading}
        status={bannerStatus}
        fetchedAtIso={fxResult?.fetchedAtIso}
        headline={
          fxResult?.data?.rates.INR
            ? `1 USD = ₹${fxResult.data.rates.INR.toFixed(2)} INR`
            : 'FX rates offline'
        }
        subtitle={
          fxResult?.data
            ? `Frankfurter ECB reference rate • Date: ${formatDisplayDate(
                fxResult.data.date
              )}. INR remains Budgeto's main currency.`
            : 'Connect once to cache currency exchange rates for 12 hours.'
        }
        onRefresh={() => void handleRefresh()}
      />

      <Card glass>
        <View style={styles.headerRow}>
          <Globe size={18} color={colors.periwinkle} />
          <Text
            style={[typography.heading, { color: colors.text, marginLeft: 8 }]}
          >
            Currency Converter Tool
          </Text>
        </View>

        <View style={{ marginTop: spacing.md }}>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Amount ({fromCurrency})
          </Text>
          <TextInput
            value={amountInput}
            onChangeText={(t) => setAmountInput(t.replace(/[^0-9.]/g, ''))}
            keyboardType="decimal-pad"
            style={[
              styles.input,
              typography.title,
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

        <View style={[styles.currencySelectRow, { marginTop: spacing.md }]}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              From
            </Text>
            <View style={[styles.chipWrap, { marginTop: 6 }]}>
              {SUPPORTED_CURRENCIES.map((c) => (
                <Chip
                  key={`from-${c.code}`}
                  label={c.code}
                  selected={fromCurrency === c.code}
                  onPress={() => setFromCurrency(c.code)}
                />
              ))}
            </View>
          </View>

          <Pressable
            onPress={() => {
              const prevFrom = fromCurrency;
              setFromCurrency(toCurrency);
              setToCurrency(prevFrom);
            }}
            accessibilityRole="button"
            accessibilityLabel="Swap currencies"
            style={[
              styles.swapBtn,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.primary,
                borderRadius: radii.pill,
              },
            ]}
          >
            <ArrowLeftRight size={16} color={colors.primary} />
          </Pressable>

          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              To
            </Text>
            <View style={[styles.chipWrap, { marginTop: 6 }]}>
              {SUPPORTED_CURRENCIES.map((c) => (
                <Chip
                  key={`to-${c.code}`}
                  label={c.code}
                  selected={toCurrency === c.code}
                  onPress={() => setToCurrency(c.code)}
                />
              ))}
            </View>
          </View>
        </View>

        <View
          style={[
            styles.resultBox,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              borderRadius: radii.chip,
              marginTop: spacing.lg,
            },
          ]}
        >
          <Text style={[typography.caption, { color: colors.muted }]}>
            Converted Estimate
          </Text>
          <Text
            style={[typography.display, { color: colors.success, marginTop: 4 }]}
          >
            {converted !== null
              ? `${targetMeta?.symbol ?? ''}${converted.toLocaleString('en-IN', {
                  maximumFractionDigits: 2,
                })} ${toCurrency}`
              : 'Rates unavailable offline'}
          </Text>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  currencySelectRow: {
    gap: 12,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  swapBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    padding: 10,
  },
  resultBox: {
    borderWidth: 1,
    padding: 16,
  },
});

