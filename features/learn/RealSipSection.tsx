import { useRouter } from 'expo-router';
import { ChevronDown, Info, Plus } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AmountText,
  ApiStatusBanner,
  Button,
  Card,
  Chip,
  LineChart,
  SegmentedControl,
} from '@/components';
import {
  API_DISCLAIMER,
  FundHistoryResult,
  getMutualFundHistory,
  MfSearchItem,
  PINNED_EXAMPLE_FUNDS,
} from '@/lib/api';
import {
  computeFundTrailingReturns,
  simulateLumpSum,
  simulateRealSip,
} from '@/lib/calculations';
import { formatDisplayDate, parseRupeeInputToPaise, toISODateString } from '@/lib/formatters';
import { useAppTheme } from '@/theme';

import { FundPickerSheet } from './FundPickerSheet';
import { MarketProxyCard } from './MarketProxyCard';

function yearsAgoIso(years: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  return toISODateString(d);
}

export function RealSipSection() {
  const router = useRouter();
  const { colors, typography, spacing, radii } = useAppTheme();

  const [mode, setMode] = useState<'sip' | 'lumpsum'>('sip');
  const [selectedFund, setSelectedFund] = useState<MfSearchItem>(() => ({
    schemeCode: PINNED_EXAMPLE_FUNDS[0]!.schemeCode,
    schemeName: PINNED_EXAMPLE_FUNDS[0]!.schemeName,
  }));
  const [pickerOpen, setPickerOpen] = useState(false);

  const [amountRupees, setAmountRupees] = useState('5000');
  const [startYearsAgo, setStartYearsAgo] = useState<1 | 3 | 5>(3);
  const [loadingNav, setLoadingNav] = useState(true);
  const [historyResult, setHistoryResult] = useState<FundHistoryResult | null>(
    null
  );

  useEffect(() => {
    let active = true;
    void getMutualFundHistory(selectedFund.schemeCode).then((res) => {
      if (!active) return;
      setHistoryResult(res);
      setLoadingNav(false);
    });
    return () => {
      active = false;
    };
  }, [selectedFund.schemeCode]);

  const handleSelectFund = (fund: MfSearchItem) => {
    if (fund.schemeCode === selectedFund.schemeCode) return;
    setLoadingNav(true);
    setSelectedFund(fund);
  };

  const handleRefresh = useCallback(async () => {
    setLoadingNav(true);
    const res = await getMutualFundHistory(selectedFund.schemeCode, {
      forceRefresh: true,
    });
    setHistoryResult(res);
    setLoadingNav(false);
  }, [selectedFund.schemeCode]);

  const startDateIso = useMemo(
    () => yearsAgoIso(startYearsAgo),
    [startYearsAgo]
  );

  const amountPaise = parseRupeeInputToPaise(amountRupees) ?? 0;

  const navAsc = useMemo(
    () => historyResult?.data?.navAsc ?? [],
    [historyResult]
  );

  const trailingReturns = useMemo(
    () => computeFundTrailingReturns(navAsc),
    [navAsc]
  );

  const sipResult = useMemo(
    () =>
      mode === 'sip'
        ? simulateRealSip({
            navAsc,
            monthlyAmountPaise: amountPaise,
            startDateIso,
          })
        : null,
    [mode, navAsc, amountPaise, startDateIso]
  );

  const lumpResult = useMemo(
    () =>
      mode === 'lumpsum'
        ? simulateLumpSum({
            navAsc,
            amountPaise,
            startDateIso,
          })
        : null,
    [mode, navAsc, amountPaise, startDateIso]
  );

  const activeSim = mode === 'sip' ? sipResult : lumpResult;

  const bannerStatus =
    historyResult?.status === 'unavailable' ? 'fallback' : historyResult?.status;

  return (
    <View style={{ gap: spacing.md }}>
      <Card glass>
        <Text style={[typography.heading, { color: colors.text }]}>
          Add Your Own Daily Plan or Monthly SIP
        </Text>
        <Text
          style={[
            typography.caption,
            { color: colors.muted, marginTop: 4, marginBottom: spacing.md },
          ]}
        >
          No inbuilt fund required — manually enter your bank daily invest plan
          or monthly SIP with 3-day, 1-day, and due-day reminders.
        </Text>
        <View style={styles.inputsRow}>
          <Button
            label="Add Daily Plan"
            variant="primary"
            leftIcon={<Plus size={15} color={colors.white} />}
            onPress={() => router.push('/trading?tab=portfolio&openAdd=daily')}
            style={{ flex: 1 }}
          />
          <Button
            label="Add Monthly SIP"
            variant="secondary"
            leftIcon={<Plus size={15} color={colors.primary} />}
            onPress={() => router.push('/trading?tab=portfolio&openAdd=monthly')}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      <SegmentedControl<'sip' | 'lumpsum'>
        value={mode}
        onChange={setMode}
        options={[
          { label: 'Real SIP', value: 'sip' },
          { label: 'Lump Sum', value: 'lumpsum' },
        ]}
      />

      {/* Fund Picker Trigger Card */}
      <Card glass>
        <Text style={[typography.caption, { color: colors.periwinkle }]}>
          Examples for learning • Educational Mutual Fund Simulator
        </Text>
        <Pressable
          onPress={() => setPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Choose mutual fund"
          style={[
            styles.pickerTrigger,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              borderRadius: radii.chip,
              marginTop: spacing.sm,
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text
              style={[typography.bodySemibold, { color: colors.text }]}
              numberOfLines={2}
            >
              {selectedFund.schemeName}
            </Text>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Tap to search all funds or pick another example
            </Text>
          </View>
          <ChevronDown size={18} color={colors.muted} />
        </Pressable>

        <View style={[styles.inputsRow, { marginTop: spacing.md }]}>
          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              {mode === 'sip' ? 'Monthly SIP (₹)' : 'Lump Sum (₹)'}
            </Text>
            <TextInput
              value={amountRupees}
              onChangeText={(t) => setAmountRupees(t.replace(/[^0-9.]/g, ''))}
              keyboardType="numeric"
              placeholder={mode === 'sip' ? '5000' : '50000'}
              placeholderTextColor={colors.muted}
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

          <View style={{ flex: 1 }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              History Horizon
            </Text>
            <View style={[styles.chipRow, { marginTop: 8 }]}>
              {([1, 3, 5] as const).map((yrs) => (
                <Chip
                  key={yrs}
                  label={`${yrs}Y`}
                  selected={startYearsAgo === yrs}
                  onPress={() => setStartYearsAgo(yrs)}
                />
              ))}
            </View>
          </View>
        </View>
      </Card>

      {/* API Status & Cache Banner */}
      <ApiStatusBanner
        loading={loadingNav}
        status={bannerStatus}
        fetchedAtIso={historyResult?.fetchedAtIso}
        headline={
          trailingReturns.latestNav
            ? `Latest NAV: ₹${trailingReturns.latestNav.toFixed(2)} (${formatDisplayDate(
                trailingReturns.latestDateIso ?? ''
              )})`
            : 'Mutual fund NAV unavailable offline'
        }
        subtitle={
          historyResult?.status === 'unavailable'
            ? 'Connect once to download historical NAV points. Cached data works offline for 24h.'
            : 'Historical NAV simulation uses actual trading-day units with holiday fallback.'
        }
        onRefresh={() => void handleRefresh()}
      />

      {/* Fund Trailing Returns 1Y / 3Y / 5Y */}
      {!loadingNav && trailingReturns.latestNav !== null ? (
        <Card glass>
          <Text style={[typography.heading, { color: colors.text }]}>
            Historical Trailing Returns (CAGR)
          </Text>
          <View style={[styles.returnsRow, { marginTop: spacing.md }]}>
            {[
              { label: '1 Year', val: trailingReturns.return1YPercent },
              { label: '3 Years', val: trailingReturns.return3YPercent },
              { label: '5 Years', val: trailingReturns.return5YPercent },
            ].map((item) => (
              <View
                key={item.label}
                style={[
                  styles.returnBox,
                  {
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.border,
                    borderRadius: radii.chip,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: colors.muted }]}>
                  {item.label}
                </Text>
                <Text
                  style={[
                    typography.heading,
                    {
                      color:
                        item.val === null
                          ? colors.muted
                          : item.val >= 0
                          ? colors.success
                          : colors.danger,
                      marginTop: 2,
                    },
                  ]}
                >
                  {item.val === null
                    ? '—'
                    : `${item.val >= 0 ? '+' : ''}${item.val}%`}
                </Text>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {/* Simulation Results & Invested vs Value Chart */}
      {!loadingNav && activeSim ? (
        <Card glass>
          <Text style={[typography.heading, { color: colors.text }]}>
            {mode === 'sip'
              ? `${startYearsAgo}-Year Real SIP Backtest`
              : `${startYearsAgo}-Year Lump Sum Backtest`}
          </Text>

          <View style={[styles.metricsGrid, { marginTop: spacing.md }]}>
            <View style={styles.metricCol}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Total Invested
              </Text>
              <AmountText
                amountPaise={activeSim.investedPaise}
                variant="heading"
                color={colors.text}
                style={{ marginTop: 2 }}
              />
            </View>
            <View style={[styles.metricCol, { alignItems: 'flex-end' }]}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Current Value
              </Text>
              <AmountText
                amountPaise={activeSim.currentValuePaise}
                variant="title"
                color={colors.success}
                style={{ marginTop: 2 }}
              />
            </View>
          </View>

          <View style={[styles.metricsGrid, { marginTop: spacing.md }]}>
            <View style={styles.metricCol}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Total Gain
              </Text>
              <AmountText
                amountPaise={activeSim.gainPaise}
                showPlusSign
                variant="bodySemibold"
                color={activeSim.gainPaise >= 0 ? colors.success : colors.danger}
              />
            </View>
            <View style={[styles.metricCol, { alignItems: 'flex-end' }]}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                {mode === 'sip' ? 'Annualized XIRR' : 'Annualized CAGR'}
              </Text>
              <Text style={[typography.heading, { color: colors.periwinkle }]}>
                {mode === 'sip'
                  ? sipResult?.xirrPercent !== null &&
                    sipResult?.xirrPercent !== undefined
                    ? `${sipResult.xirrPercent}% p.a.`
                    : '—'
                  : lumpResult?.cagrPercent !== null &&
                    lumpResult?.cagrPercent !== undefined
                  ? `${lumpResult.cagrPercent}% p.a.`
                  : '—'}
              </Text>
            </View>
          </View>

          <View style={{ marginTop: spacing.lg }}>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginBottom: 8 },
              ]}
            >
              Portfolio Value (solid) vs Invested Capital (dashed)
            </Text>
            <LineChart
              data={activeSim.series.map((pt) => ({
                label: formatDisplayDate(pt.dateIso),
                value: pt.valuePaise,
                secondaryValue: pt.investedPaise,
              }))}
              lineColor={colors.success}
              secondaryColor={colors.periwinkle}
              showZeroLine={false}
            />
          </View>

          <View style={[styles.noteRow, { marginTop: spacing.md }]}>
            <Info size={13} color={colors.muted} />
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginLeft: 6, flex: 1, fontSize: 11 },
              ]}
            >
              {API_DISCLAIMER}. Educational simulation only — never take this as
              a buy recommendation.
            </Text>
          </View>
        </Card>
      ) : null}

      {/* Phase 2 Server Market Proxy (Gold/Silver & Indices when backend is connected) */}
      <MarketProxyCard />

      <FundPickerSheet
        visible={pickerOpen}
        selectedCode={selectedFund.schemeCode}
        onClose={() => setPickerOpen(false)}
        onSelectFund={handleSelectFund}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  pickerTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  inputsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  returnsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  returnBox: {
    flex: 1,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
  },
  metricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  metricCol: {
    flex: 1,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
});

