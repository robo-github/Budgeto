import * as Haptics from 'expo-haptics';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  AlertOctagon,
  ArrowDownLeft,
  CandlestickChart,
  Check,
  Lightbulb,
  Link2,
  PiggyBank,
  Plus,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  AmountText,
  Button,
  Card,
  Chip,
  ConfirmDialog,
  DonutChart,
  EmptyState,
  LineChart,
  LuxuryCanvas,
  SegmentedControl,
  Snackbar,
} from '@/components';
import { AddHoldingSheet } from './AddHoldingSheet';
import { AddTradeSheet } from './AddTradeSheet';
import { NotionJournalSheet } from './NotionJournalSheet';
import { SubtleSyncPill } from './SubtleSyncPill';
import { TradingCalendarCard } from './TradingCalendarCard';
import { TradingLimitsSheet } from './TradingLimitsSheet';
import { WithdrawProfitSheet } from './WithdrawProfitSheet';
import {
  diffNotionSyncedTrades,
  fetchNotionStatus,
  NotionJournalStatus,
  pullTradesFromNotionBackend,
  pushTradesToNotionBackend,
} from '@/lib/api';
import { clearLegacyStoredNotionConfig } from '@/lib/auth/sessionStorage';
import {
  analyzeTrades,
  computeMonthBucketSummaries,
  estimateMonthlyInvestmentPaise,
  filterTradesByDateRange,
  getHoldingPeriodStatus,
  getHoldingRecentDayStrip,
  getHoldingRecentMonthStrip,
  getInvestmentPlanScheduleLabel,
  getPresetDateBounds,
  HOLDING_TYPE_META,
  isValidIsoDate,
  PlanDayPaymentStatus,
  summarizeHoldings,
  TradeDateFilterPreset,
} from '@/lib/calculations';
import {
  formatCurrency,
  formatDisplayDate,
  toISODateString,
  toMonthKey,
} from '@/lib/formatters';
import { useAuthStore, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import { Holding, InvestmentCadence, TradeEntry } from '@/types';

type TradingTab = 'journal' | 'portfolio';

export interface TradingAndPortfolioViewProps {
  initialTab?: TradingTab;
  lockToPortfolio?: boolean;
}

export function TradingAndPortfolioView({
  initialTab,
  lockToPortfolio = false,
}: TradingAndPortfolioViewProps) {
  const { colors, typography, spacing, radii } = useAppTheme();
  const params = useLocalSearchParams<{ tab?: string; openAdd?: string }>();

  const authToken = useAuthStore((s) => s.token);
  const apiBaseUrl = useAuthStore((s) => s.apiBaseUrl);
  const settings = useFinanceStore((s) => s.settings);
  const buckets = useFinanceStore((s) => s.buckets);
  const incomes = useFinanceStore((s) => s.incomes);
  const expenses = useFinanceStore((s) => s.expenses);
  const bucketTransfers = useFinanceStore((s) => s.bucketTransfers);
  const trades = useFinanceStore((s) => s.trades);
  const holdings = useFinanceStore((s) => s.holdings);
  const upsertTrade = useFinanceStore((s) => s.upsertTrade);
  const upsertTrades = useFinanceStore((s) => s.upsertTrades);
  const setHoldingPaymentStatus = useFinanceStore(
    (s) => s.setHoldingPaymentStatus
  );
  const deleteTrade = useFinanceStore((s) => s.deleteTrade);
  const deleteTrades = useFinanceStore((s) => s.deleteTrades);
  const deleteHolding = useFinanceStore((s) => s.deleteHolding);

  const tradingActive =
    settings.enabledModules.trading || trades.length > 0;
  const requestedAdd: InvestmentCadence | null =
    params.openAdd === 'daily' ||
    params.openAdd === 'monthly' ||
    params.openAdd === 'one_time'
      ? params.openAdd
      : null;

  const [tab, setTab] = useState<TradingTab>(
    lockToPortfolio
      ? 'portfolio'
      : params.tab === 'portfolio' || requestedAdd !== null
        ? 'portfolio'
        : params.tab === 'journal'
          ? 'journal'
          : initialTab
            ? initialTab
            : tradingActive
              ? 'journal'
              : 'portfolio'
  );
  const activeTab: TradingTab = lockToPortfolio ? 'portfolio' : tab;
  const [tradeSheetOpen, setTradeSheetOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<TradeEntry | null>(null);
  const [holdingSheetOpen, setHoldingSheetOpen] = useState(
    requestedAdd !== null
  );
  const [defaultHoldingCadence, setDefaultHoldingCadence] =
    useState<InvestmentCadence>(requestedAdd ?? 'monthly');
  const [editingHolding, setEditingHolding] = useState<Holding | null>(null);
  const [withdrawSheetOpen, setWithdrawSheetOpen] = useState(false);
  const [limitsSheetOpen, setLimitsSheetOpen] = useState(false);
  const [deletingTrade, setDeletingTrade] = useState<TradeEntry | null>(null);
  const [deletingHolding, setDeletingHolding] = useState<Holding | null>(null);
  const [visibleTradesLimit, setVisibleTradesLimit] = useState(25);
  const [visibleHoldingsLimit, setVisibleHoldingsLimit] = useState(25);
  const [notionSheetOpen, setNotionSheetOpen] = useState(false);
  const [notionStatus, setNotionStatus] = useState<NotionJournalStatus | null>(
    null
  );
  const [notionSyncing, setNotionSyncing] = useState(false);
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const tradesRef = useRef(trades);
  tradesRef.current = trades;
  const notionStatusRef = useRef(notionStatus);
  notionStatusRef.current = notionStatus;
  const syncInFlightRef = useRef(false);
  const lastAutoPullAtRef = useRef(0);
  const screenFocusedRef = useRef(true);

  const syncNotionFromBackend = useCallback(
    async (
      options: {
        force?: boolean;
        silent?: boolean;
        promptConnectIfUnlinked?: boolean;
      } = {}
    ) => {
      const {
        force = false,
        silent = false,
        promptConnectIfUnlinked = force,
      } = options;
      if (!authToken || !apiBaseUrl) return;
      if (syncInFlightRef.current) return;

      const nowMs = Date.now();
      if (!force && nowMs - lastAutoPullAtRef.current < 8_000) {
        return;
      }

      syncInFlightRef.current = true;
      if (!silent) setNotionSyncing(true);
      try {
        let activeStatus = notionStatusRef.current;
        if (!activeStatus || force) {
          const statusRes = await fetchNotionStatus({
            baseUrl: apiBaseUrl,
            token: authToken,
          });
          if (!statusRes.ok) {
            if (!silent) setToast(statusRes.error);
            return;
          }
          activeStatus = statusRes.data;
          notionStatusRef.current = statusRes.data;
          setNotionStatus(statusRes.data);
        }

        if (!activeStatus.connected) {
          if (promptConnectIfUnlinked) setNotionSheetOpen(true);
          return;
        }
        if (!force && !activeStatus.autoSync) {
          return;
        }

        const pullRes = await pullTradesFromNotionBackend({
          baseUrl: apiBaseUrl,
          token: authToken,
        });
        lastAutoPullAtRef.current = Date.now();

        if (!pullRes.ok) {
          if (!silent) setToast(pullRes.error);
          if (force && pullRes.statusCode === 409) {
            setNotionSheetOpen(true);
          }
          return;
        }

        const { added, updated, changed, removedIds } = diffNotionSyncedTrades(
          pullRes.data.trades,
          tradesRef.current
        );

        if (changed.length > 0 || removedIds.length > 0) {
          if (changed.length > 0) {
            await upsertTrades(changed);
          }
          if (removedIds.length > 0) {
            await deleteTrades(removedIds);
          }
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          if (removedIds.length > 0 && changed.length === 0) {
            setToast(
              `Removed ${removedIds.length} deleted Notion trade${
                removedIds.length === 1 ? '' : 's'
              }`
            );
          } else if (added.length > 0 && updated.length === 0 && removedIds.length === 0) {
            setToast(
              `Synced ${added.length} new trade${added.length === 1 ? '' : 's'} from Notion`
            );
          } else {
            setToast(
              `Synced Notion (${added.length} new, ${updated.length} updated, ${removedIds.length} removed)`
            );
          }
        } else if (!silent) {
          setToast(
            `Up to date (${pullRes.data.trades.length} Notion trade${
              pullRes.data.trades.length === 1 ? '' : 's'
            })`
          );
        }
      } finally {
        syncInFlightRef.current = false;
        if (!silent) setNotionSyncing(false);
      }
    },
    [authToken, apiBaseUrl, upsertTrades, deleteTrades]
  );

  useEffect(() => {
    void clearLegacyStoredNotionConfig();
    if (!authToken || !apiBaseUrl) return;
    void syncNotionFromBackend({ force: false, silent: true });
  }, [authToken, apiBaseUrl, syncNotionFromBackend]);

  // Automatically sync when returning to this screen or periodically in foreground
  useFocusEffect(
    useCallback(() => {
      screenFocusedRef.current = true;
      void syncNotionFromBackend({ force: false, silent: true });

      const timer = setInterval(() => {
        if (
          screenFocusedRef.current &&
          AppState.currentState === 'active'
        ) {
          void syncNotionFromBackend({ force: false, silent: true });
        }
      }, 20_000);

      return () => {
        screenFocusedRef.current = false;
        clearInterval(timer);
      };
    }, [syncNotionFromBackend])
  );

  // Immediately pull new Notion rows when switching back from the Notion app
  useEffect(() => {
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && screenFocusedRef.current) {
        void syncNotionFromBackend({ force: false, silent: true });
      }
    });

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handleWindowFocus = () => {
        if (screenFocusedRef.current) {
          void syncNotionFromBackend({ force: false, silent: true });
        }
      };
      window.addEventListener('focus', handleWindowFocus);
      return () => {
        appStateSub.remove();
        window.removeEventListener('focus', handleWindowFocus);
      };
    }

    return () => {
      appStateSub.remove();
    };
  }, [syncNotionFromBackend]);

  const now = useMemo(() => new Date(), []);
  const todayIso = toISODateString(now);
  const currentMonthKey = toMonthKey(todayIso);
  const [selectedCalendarMonth, setSelectedCalendarMonth] = useState<
    string | null
  >(null);
  const [datePreset, setDatePreset] =
    useState<TradeDateFilterPreset>('all_time');
  const [customStartDate, setCustomStartDate] = useState(
    `${currentMonthKey}-01`
  );
  const [customEndDate, setCustomEndDate] = useState(todayIso);

  const filteredTrades = useMemo(
    () =>
      filterTradesByDateRange({
        trades,
        preset: datePreset,
        todayIso,
        customStartIso: customStartDate,
        customEndIso: customEndDate,
      }),
    [trades, datePreset, todayIso, customStartDate, customEndDate]
  );

  const sortedTrades = useMemo(
    () =>
      [...filteredTrades].sort((a, b) =>
        `${b.date}-${b.createdAt}`.localeCompare(`${a.date}-${a.createdAt}`)
      ),
    [filteredTrades]
  );

  const allTradesNewestMonthKey = useMemo(() => {
    let latestDate = '';
    for (const t of trades) {
      if (t.date > latestDate) latestDate = t.date;
    }
    return latestDate ? toMonthKey(latestDate) : currentMonthKey;
  }, [trades, currentMonthKey]);

  const activeCalendarMonth = useMemo(() => {
    if (selectedCalendarMonth) return selectedCalendarMonth;
    if (datePreset === 'this_week' || datePreset === 'this_month') {
      return currentMonthKey;
    }
    if (datePreset === 'custom' && isValidIsoDate(customEndDate)) {
      return toMonthKey(customEndDate.trim());
    }
    const hasCurrentMonthTrades = trades.some(
      (t) => toMonthKey(t.date) === currentMonthKey
    );
    if (!hasCurrentMonthTrades && trades.length > 0) {
      return allTradesNewestMonthKey;
    }
    return currentMonthKey;
  }, [
    selectedCalendarMonth,
    datePreset,
    customEndDate,
    trades,
    currentMonthKey,
    allTradesNewestMonthKey,
  ]);

  const tradingBucketSummary = useMemo(() => {
    const summaries = computeMonthBucketSummaries({
      buckets,
      incomes,
      expenses,
      transfers: bucketTransfers,
      monthKey: currentMonthKey,
    });
    return summaries.find((b) => b.type === 'trading');
  }, [buckets, incomes, expenses, bucketTransfers, currentMonthKey]);

  const analytics = useMemo(
    () =>
      analyzeTrades({
        trades,
        monthlyTradingCapPaise: settings.monthlyTradingCapPaise,
        monthlyMaxLossPaise: settings.monthlyMaxLossPaise ?? 150_000,
        currentMonthKey,
        todayIso,
      }),
    [
      trades,
      settings.monthlyTradingCapPaise,
      settings.monthlyMaxLossPaise,
      currentMonthKey,
      todayIso,
    ]
  );

  const filteredAnalytics = useMemo(
    () =>
      analyzeTrades({
        trades: filteredTrades,
        monthlyTradingCapPaise: settings.monthlyTradingCapPaise,
        monthlyMaxLossPaise: settings.monthlyMaxLossPaise ?? 150_000,
        currentMonthKey,
        todayIso,
      }),
    [
      filteredTrades,
      settings.monthlyTradingCapPaise,
      settings.monthlyMaxLossPaise,
      currentMonthKey,
      todayIso,
    ]
  );

  const activeRangeBounds = useMemo(
    () =>
      getPresetDateBounds({
        preset: datePreset,
        todayIso,
        customStartIso: customStartDate,
        customEndIso: customEndDate,
      }),
    [datePreset, todayIso, customStartDate, customEndDate]
  );

  const handleSelectDatePreset = (nextPreset: TradeDateFilterPreset) => {
    setDatePreset(nextPreset);
    setSelectedCalendarMonth(null);
    setVisibleTradesLimit(25);
    if (nextPreset === 'custom' && sortedTrades.length === 0 && trades.length > 0) {
      const oldest = trades.reduce(
        (min, t) => (t.date < min ? t.date : min),
        trades[0]!.date
      );
      setCustomStartDate(oldest);
      setCustomEndDate(todayIso);
    }
  };

  const portfolio = useMemo(() => summarizeHoldings(holdings), [holdings]);

  const plannedMonthlyInvestPaise = useMemo(
    () =>
      holdings.reduce((sum, h) => sum + estimateMonthlyInvestmentPaise(h), 0),
    [holdings]
  );

  const handleOpenAddPlan = (mode: InvestmentCadence) => {
    setEditingHolding(null);
    setDefaultHoldingCadence(mode);
    setHoldingSheetOpen(true);
  };

  const handleSetPlanStatus = async (
    holding: Holding,
    dateIso: string,
    status: PlanDayPaymentStatus
  ) => {
    await setHoldingPaymentStatus({
      holdingId: holding.id,
      dateIso,
      status,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const label =
      status === 'paid'
        ? `Marked ${holding.name} Paid (${formatDisplayDate(dateIso)})`
        : status === 'not_paid'
          ? `Marked ${holding.name} Not Paid (${formatDisplayDate(dateIso)})`
          : `Cleared status for ${holding.name} (${formatDisplayDate(dateIso)})`;
    setToast(label);
  };

  const handleCycleStripStatus = (
    holding: Holding,
    dateIso: string,
    current: PlanDayPaymentStatus
  ) => {
    const next: PlanDayPaymentStatus =
      current === 'pending'
        ? 'paid'
        : current === 'paid'
          ? 'not_paid'
          : 'pending';
    void handleSetPlanStatus(holding, dateIso, next);
  };

  const handleQuickNotionSync = async () => {
    await syncNotionFromBackend({ force: true, silent: false });
  };

  const handlePullToRefresh = async () => {
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setPullRefreshing(true);
    try {
      await syncNotionFromBackend({
        force: true,
        silent: false,
        promptConnectIfUnlinked: false,
      });
    } finally {
      setPullRefreshing(false);
    }
  };

  const maxMonthlyBarAbs = useMemo(
    () =>
      Math.max(
        1,
        ...analytics.monthlyBars.map((b) => Math.abs(b.pnlPaise))
      ),
    [analytics.monthlyBars]
  );

  const winLossSlices = useMemo(() => {
    const out: { id: string; label: string; value: number; color: string }[] = [];
    if (filteredAnalytics.winCount > 0) {
      out.push({
        id: 'wins',
        label: 'Wins',
        value: filteredAnalytics.winCount,
        color: colors.success,
      });
    }
    if (filteredAnalytics.lossCount > 0) {
      out.push({
        id: 'losses',
        label: 'Losses',
        value: filteredAnalytics.lossCount,
        color: colors.danger,
      });
    }
    if (filteredAnalytics.breakevenCount > 0) {
      out.push({
        id: 'even',
        label: 'Breakeven',
        value: filteredAnalytics.breakevenCount,
        color: colors.muted,
      });
    }
    return out;
  }, [filteredAnalytics, colors]);

  return (
    <LuxuryCanvas>
      <Stack.Screen
        options={{
          title: lockToPortfolio
            ? 'Portfolio & Invest Plans'
            : activeTab === 'portfolio'
              ? 'Portfolio & Invest Plans'
              : 'Trading Journal',
          headerStyle: { backgroundColor: colors.heroDeepStart },
          headerTintColor: colors.white,
        }}
      />

      <ScrollView
        contentContainerStyle={{
          padding: spacing.xl,
          paddingBottom: 60,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={pullRefreshing}
            onRefresh={() => void handlePullToRefresh()}
            tintColor={colors.periwinkle}
            colors={[colors.periwinkle, colors.primary]}
            progressBackgroundColor={colors.card}
          />
        }
      >
        <SubtleSyncPill
          visible={pullRefreshing || notionSyncing}
          label={pullRefreshing ? 'Refreshing trades...' : 'Syncing with Notion...'}
        />

        {!lockToPortfolio ? (
          <SegmentedControl<TradingTab>
            value={activeTab}
            onChange={setTab}
            options={[
              { label: 'Trades Journal', value: 'journal' },
              { label: 'Long-Term Portfolio', value: 'portfolio' },
            ]}
          />
        ) : null}

        {activeTab === 'journal' ? (
          <>
            {/* Stop Trading Alert Banner */}
            {analytics.lossLimitReached ? (
              <Card
                style={{
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.danger,
                  borderWidth: 1,
                }}
              >
                <View style={styles.rowStart}>
                  <AlertOctagon size={22} color={colors.danger} />
                  <View style={{ flex: 1, marginLeft: spacing.sm }}>
                    <Text
                      style={[typography.bodySemibold, { color: colors.danger }]}
                    >
                      Stop trading this month
                    </Text>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.text, marginTop: 2 },
                      ]}
                    >
                      Your realized loss ({formatCurrency(Math.abs(analytics.monthPnlPaise))})
                      reached your monthly max loss guardrail (
                      {formatCurrency(settings.monthlyMaxLossPaise ?? 150_000)}).
                      Protect your capital and pause until next month.
                    </Text>
                  </View>
                </View>
              </Card>
            ) : null}

            {/* Date Range Filter Bar */}
            <View style={{ gap: 8 }}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterChipsRow}
              >
                {(
                  [
                    { key: 'all_time', label: 'All Time' },
                    { key: 'this_week', label: 'This Week' },
                    { key: 'this_month', label: 'This Month' },
                    { key: 'this_year', label: 'This Year' },
                    { key: 'custom', label: 'Custom Range' },
                  ] as { key: TradeDateFilterPreset; label: string }[]
                ).map((item) => (
                  <Chip
                    key={item.key}
                    label={item.label}
                    selected={datePreset === item.key}
                    onPress={() => handleSelectDatePreset(item.key)}
                  />
                ))}
              </ScrollView>

              {datePreset === 'custom' ? (
                <Card glass>
                  <View style={styles.customRangeHeader}>
                    <Text style={[typography.bodySemibold, { color: colors.text }]}>
                      Custom Date Range
                    </Text>
                    <Pressable
                      onPress={() => {
                        setCustomStartDate(`${currentMonthKey}-01`);
                        setCustomEndDate(todayIso);
                      }}
                      hitSlop={8}
                    >
                      <Text style={[typography.caption, { color: colors.periwinkle }]}>
                        Reset
                      </Text>
                    </Pressable>
                  </View>
                  <View style={styles.customRangeInputsRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.caption, { color: colors.muted }]}>
                        From (YYYY-MM-DD)
                      </Text>
                      <TextInput
                        value={customStartDate}
                        onChangeText={setCustomStartDate}
                        placeholder="2026-10-01"
                        placeholderTextColor={colors.muted}
                        autoCapitalize="none"
                        autoCorrect={false}
                        style={[
                          styles.dateInput,
                          typography.bodyMedium,
                          {
                            color: colors.text,
                            borderColor: isValidIsoDate(customStartDate)
                              ? colors.border
                              : colors.danger,
                            backgroundColor: colors.surfaceElevated,
                            borderRadius: radii.sm,
                          },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.caption, { color: colors.muted }]}>
                        To (YYYY-MM-DD)
                      </Text>
                      <TextInput
                        value={customEndDate}
                        onChangeText={setCustomEndDate}
                        placeholder={todayIso}
                        placeholderTextColor={colors.muted}
                        autoCapitalize="none"
                        autoCorrect={false}
                        style={[
                          styles.dateInput,
                          typography.bodyMedium,
                          {
                            color: colors.text,
                            borderColor: isValidIsoDate(customEndDate)
                              ? colors.border
                              : colors.danger,
                            backgroundColor: colors.surfaceElevated,
                            borderRadius: radii.sm,
                          },
                        ]}
                      />
                    </View>
                  </View>
                  {activeRangeBounds.startIso && activeRangeBounds.endIso ? (
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.muted, marginTop: 6 },
                      ]}
                    >
                      Showing {filteredTrades.length} trade
                      {filteredTrades.length === 1 ? '' : 's'} ({formatDisplayDate(activeRangeBounds.startIso)} –{' '}
                      {formatDisplayDate(activeRangeBounds.endIso)})
                    </Text>
                  ) : null}
                </Card>
              ) : null}
            </View>

            {/* Trading Performance Hero & 6-KPI Overview */}
            <Card glass>
              <View style={styles.rowBetween}>
                <View style={styles.rowCenter}>
                  <CandlestickChart size={18} color={colors.trading} />
                  <Text
                    style={[
                      typography.heading,
                      { color: colors.text, marginLeft: 8 },
                    ]}
                  >
                    Trading Overview
                  </Text>
                </View>
                <View style={styles.headerActionsRow}>
                  {notionStatus?.connected ? (
                    <Pressable
                      onPress={() => void handleQuickNotionSync()}
                      hitSlop={8}
                      disabled={notionSyncing}
                      accessibilityRole="button"
                      accessibilityLabel="Sync Notion trades"
                      style={[
                        styles.headerIconBtn,
                        {
                          backgroundColor: colors.surfaceElevated,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <RefreshCw size={15} color={colors.periwinkle} />
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => setNotionSheetOpen(true)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Notion Trade Journal settings"
                    style={[
                      styles.notionHeaderBtn,
                      {
                        backgroundColor: colors.surfaceElevated,
                        borderColor: notionStatus?.connected
                          ? colors.success
                          : notionStatus?.requiresSelection
                            ? colors.warning
                            : colors.border,
                      },
                    ]}
                  >
                    <Link2
                      size={14}
                      color={
                        notionStatus?.connected
                          ? colors.success
                          : notionStatus?.requiresSelection
                            ? colors.warning
                            : colors.periwinkle
                      }
                    />
                    <Text
                      style={[
                        styles.notionHeaderBtnText,
                        {
                          color: notionStatus?.connected
                            ? colors.text
                            : notionStatus?.requiresSelection
                              ? colors.warning
                              : colors.periwinkle,
                        },
                      ]}
                    >
                      {notionStatus?.requiresSelection ? 'Pick Source' : 'Notion'}
                    </Text>
                    {notionStatus?.connected ? (
                      <View
                        style={[
                          styles.statusDot,
                          { backgroundColor: colors.success },
                        ]}
                      />
                    ) : null}
                  </Pressable>

                  <Pressable
                    onPress={() => setLimitsSheetOpen(true)}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Edit trading guardrails"
                    style={[
                      styles.headerIconBtn,
                      {
                        backgroundColor: colors.surfaceElevated,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <SlidersHorizontal size={16} color={colors.muted} />
                  </Pressable>
                </View>
              </View>

              {/* Hero Row: Net Profit vs Gross P&L */}
              <View style={[styles.metricsGrid, { marginTop: spacing.md }]}>
                <View style={styles.metricCol}>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Net Profit
                  </Text>
                  <AmountText
                    amountPaise={filteredAnalytics.totalPnlPaise}
                    showPlusSign
                    variant="title"
                    color={
                      filteredAnalytics.totalPnlPaise >= 0 ? colors.success : colors.danger
                    }
                    style={{ marginTop: 2 }}
                  />
                  <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                    This month:{' '}
                    {formatCurrency(analytics.monthPnlPaise, {
                      showPlusSign: true,
                    })}
                  </Text>
                </View>
                <View style={[styles.metricCol, { alignItems: 'flex-end' }]}>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Gross P&L
                  </Text>
                  <AmountText
                    amountPaise={filteredAnalytics.grossPnlPaise}
                    showPlusSign
                    variant="heading"
                    color={
                      filteredAnalytics.grossPnlPaise >= 0 ? colors.success : colors.danger
                    }
                    style={{ marginTop: 4 }}
                  />
                  <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                    Charges: {formatCurrency(filteredAnalytics.totalChargesPaise)}
                  </Text>
                </View>
              </View>

              {/* 4-Tile KPI Grid: Total Trades, Win Rate, Total Profit, Total Loss */}
              <View style={[styles.kpiGridRow, { marginTop: spacing.md }]}>
                <View
                  style={[
                    styles.kpiTile,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      borderRadius: radii.chip,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Total Trades
                  </Text>
                  <Text style={[typography.heading, { color: colors.text, marginTop: 2 }]}>
                    {filteredAnalytics.totalTrades}
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                    {filteredAnalytics.winCount}W • {filteredAnalytics.lossCount}L
                    {filteredAnalytics.breakevenCount > 0 ? ` • ${filteredAnalytics.breakevenCount}E` : ''}
                  </Text>
                </View>

                <View
                  style={[
                    styles.kpiTile,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      borderRadius: radii.chip,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Win Rate
                  </Text>
                  <Text
                    style={[
                      typography.heading,
                      {
                        color:
                          filteredAnalytics.winRatePercent >= 50
                            ? colors.success
                            : filteredAnalytics.totalTrades > 0
                              ? colors.warning
                              : colors.text,
                        marginTop: 2,
                      },
                    ]}
                  >
                    {filteredAnalytics.winRatePercent}%
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                    Today:{' '}
                    {formatCurrency(analytics.todayPnlPaise, { showPlusSign: true })}
                  </Text>
                </View>
              </View>

              <View style={[styles.kpiGridRow, { marginTop: 8 }]}>
                <View
                  style={[
                    styles.kpiTile,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      borderRadius: radii.chip,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Total Profit
                  </Text>
                  <AmountText
                    amountPaise={filteredAnalytics.totalProfitPaise}
                    showPlusSign
                    variant="heading"
                    color={colors.success}
                    style={{ marginTop: 2 }}
                  />
                  <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                    Avg win: {formatCurrency(filteredAnalytics.avgWinPaise)}
                  </Text>
                </View>

                <View
                  style={[
                    styles.kpiTile,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                      borderRadius: radii.chip,
                    },
                  ]}
                >
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Total Loss
                  </Text>
                  <AmountText
                    amountPaise={
                      filteredAnalytics.totalLossPaise > 0 ? -filteredAnalytics.totalLossPaise : 0
                    }
                    variant="heading"
                    color={
                      filteredAnalytics.totalLossPaise > 0 ? colors.danger : colors.muted
                    }
                    style={{ marginTop: 2 }}
                  />
                  <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                    Max loss:{' '}
                    {filteredAnalytics.biggestLossPaise > 0
                      ? formatCurrency(-filteredAnalytics.biggestLossPaise)
                      : formatCurrency(0)}
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.rowBetween,
                  { marginTop: spacing.md, paddingHorizontal: 2 },
                ]}
              >
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Monthly Cap: {formatCurrency(settings.monthlyTradingCapPaise)}
                </Text>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Bucket bal: {formatCurrency(tradingBucketSummary?.remainingPaise ?? 0)}
                </Text>
              </View>

              <View style={[styles.actionRow, { marginTop: spacing.md }]}>
                <Button
                  label="Log Trade"
                  leftIcon={<Plus size={16} color={colors.white} />}
                  onPress={() => {
                    setEditingTrade(null);
                    setTradeSheetOpen(true);
                  }}
                  style={{ flex: 1 }}
                />
                <Button
                  label="Withdraw Profit"
                  variant="secondary"
                  leftIcon={<ArrowDownLeft size={16} color={colors.primary} />}
                  onPress={() => setWithdrawSheetOpen(true)}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>

            {/* Daily P&L Heatmap Calendar */}
            <TradingCalendarCard
              trades={filteredTrades}
              monthKey={activeCalendarMonth}
              currentMonthKey={currentMonthKey}
              onChangeMonth={setSelectedCalendarMonth}
              onSelectTrade={(tr) => {
                setEditingTrade(tr);
                setTradeSheetOpen(true);
              }}
            />

            {/* Key Trading Stats card removed/merged into clean Trading Overview KPI tiles above */}

            {/* Charts: Cumulative P&L Line + Monthly Bars + Win/Loss Donut */}
            {filteredTrades.length > 0 ? (
              <>
                <Card glass>
                  <Text style={[typography.heading, { color: colors.text }]}>
                    Cumulative P&L
                  </Text>
                  <View style={{ marginTop: spacing.md }}>
                    <LineChart
                      data={filteredAnalytics.cumulativeSeries.map((pt) => ({
                        label: formatDisplayDate(pt.date),
                        value: pt.cumulativePnlPaise,
                      }))}
                      lineColor={
                        filteredAnalytics.totalPnlPaise >= 0
                          ? colors.success
                          : colors.danger
                      }
                    />
                  </View>
                </Card>

                <Card glass>
                  <Text style={[typography.heading, { color: colors.text }]}>
                    Monthly P&L (6 Months)
                  </Text>
                  <View style={[styles.barsRow, { marginTop: spacing.lg }]}>
                    {analytics.monthlyBars.map((bar) => {
                      const barHeight =
                        bar.pnlPaise !== 0
                          ? Math.max(
                              10,
                              Math.round(
                                (Math.abs(bar.pnlPaise) / maxMonthlyBarAbs) * 56
                              )
                            )
                          : 4;
                      const barColor =
                        bar.pnlPaise > 0
                          ? colors.success
                          : bar.pnlPaise < 0
                          ? colors.danger
                          : colors.border;
                      return (
                        <View key={bar.monthKey} style={styles.barCol}>
                          <View style={styles.barTrack}>
                            <View
                              style={{
                                width: 18,
                                height: barHeight,
                                backgroundColor: barColor,
                                borderRadius: radii.sm,
                              }}
                            />
                          </View>
                          <Text
                            style={[
                              typography.caption,
                              { color: colors.muted, marginTop: 6, fontSize: 11 },
                            ]}
                          >
                            {bar.label}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </Card>

                {winLossSlices.length > 0 ? (
                  <Card glass>
                    <Text style={[typography.heading, { color: colors.text }]}>
                      Win / Loss Breakdown
                    </Text>
                    <View
                      style={{ alignItems: 'center', marginTop: spacing.md }}
                    >
                      <DonutChart
                        slices={winLossSlices}
                        centerTitle={`${filteredAnalytics.winRatePercent}%`}
                        centerSubtitle="Win rate"
                      />
                    </View>
                  </Card>
                ) : null}
              </>
            ) : null}

            {/* Rule-based Insights */}
            {filteredAnalytics.insights.length > 0 ? (
              <Card glass>
                <View style={styles.rowCenter}>
                  <Lightbulb size={18} color={colors.warning} />
                  <Text
                    style={[
                      typography.heading,
                      { color: colors.text, marginLeft: 8 },
                    ]}
                  >
                    Rule-Based Insights
                  </Text>
                </View>
                <View style={{ marginTop: spacing.sm, gap: 6 }}>
                  {filteredAnalytics.insights.map((insight, idx) => (
                    <Text
                      key={idx}
                      style={[typography.body, { color: colors.muted }]}
                    >
                      • {insight}
                    </Text>
                  ))}
                </View>
              </Card>
            ) : null}

            {/* Recent Trades Log */}
            <Card glass>
              <View style={styles.rowBetween}>
                <Text style={[typography.heading, { color: colors.text }]}>
                  Trades History
                </Text>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  {sortedTrades.length} logged
                </Text>
              </View>

              {sortedTrades.length > 0 ? (
                <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                  {sortedTrades.slice(0, visibleTradesLimit).map((t) => {
                    const isWin = t.realizedPnlPaise >= 0;
                    const isBuy = t.side === 'buy';
                    return (
                      <View
                        key={t.id}
                        style={[
                          styles.historyRow,
                          { borderBottomColor: colors.border },
                        ]}
                      >
                        <View style={styles.historyTopRow}>
                          <Pressable
                            onPress={() => {
                              setEditingTrade(t);
                              setTradeSheetOpen(true);
                            }}
                            style={styles.historySymbolWrap}
                          >
                            <Text
                              style={[
                                typography.bodySemibold,
                                { color: colors.text },
                              ]}
                              numberOfLines={1}
                              ellipsizeMode="tail"
                            >
                              {t.symbol}
                            </Text>
                          </Pressable>

                          <View style={styles.historyRightWrap}>
                            <AmountText
                              amountPaise={t.realizedPnlPaise}
                              showPlusSign
                              variant="bodySemibold"
                              color={isWin ? colors.success : colors.danger}
                            />
                            <Pressable
                              onPress={() => setDeletingTrade(t)}
                              hitSlop={8}
                              accessibilityRole="button"
                              accessibilityLabel={`Delete ${t.symbol} trade`}
                            >
                              <Trash2 size={16} color={colors.muted} />
                            </Pressable>
                          </View>
                        </View>

                        <Pressable
                          onPress={() => {
                            setEditingTrade(t);
                            setTradeSheetOpen(true);
                          }}
                          style={styles.historyMetaRow}
                        >
                          <View
                            style={[
                              styles.miniBadge,
                              {
                                backgroundColor: isBuy
                                  ? colors.successSoft
                                  : colors.dangerSoft,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniBadgeText,
                                { color: isBuy ? colors.success : colors.danger },
                              ]}
                            >
                              {t.side.toUpperCase()}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.miniBadge,
                              {
                                backgroundColor: colors.surfaceElevated,
                                borderWidth: 1,
                                borderColor: colors.border,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.miniBadgeText,
                                { color: colors.muted },
                              ]}
                            >
                              {t.tag === 'long_term' ? 'long-term' : t.tag}
                            </Text>
                          </View>

                          <Text
                            style={[
                              typography.caption,
                              { color: colors.muted, flexShrink: 1 },
                            ]}
                            numberOfLines={1}
                          >
                            {formatDisplayDate(t.date)} • Qty {t.quantity} • Chg{' '}
                            {formatCurrency(t.chargesPaise)}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                  {sortedTrades.length > visibleTradesLimit ? (
                    <Button
                      label={`Load 25 more (${sortedTrades.length - visibleTradesLimit} remaining)`}
                      variant="secondary"
                      fullWidth
                      onPress={() => setVisibleTradesLimit((prev) => prev + 25)}
                    />
                  ) : null}
                </View>
              ) : (
                <View style={{ marginTop: spacing.md }}>
                  <EmptyState
                    title="No trades logged yet"
                    description="Tap Log Trade above to record stock, F&O, or crypto trades with automatic P&L and rule-based risk insights."
                  />
                </View>
              )}
            </Card>
          </>
        ) : (
          <>
            {/* Portfolio Summary Card */}
            <Card glass>
              <View style={styles.rowBetween}>
                <View style={styles.rowCenter}>
                  <PiggyBank size={18} color={colors.success} />
                  <Text
                    style={[
                      typography.heading,
                      { color: colors.text, marginLeft: 8 },
                    ]}
                  >
                    Long-Term Portfolio
                  </Text>
                </View>
                <Button
                  label="Add"
                  variant="secondary"
                  leftIcon={<Plus size={15} color={colors.primary} />}
                  onPress={() => handleOpenAddPlan('monthly')}
                />
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  gap: 8,
                  marginTop: spacing.md,
                }}
              >
                <Button
                  label="+ Daily Bank Plan"
                  variant="primary"
                  onPress={() => handleOpenAddPlan('daily')}
                  style={{ flex: 1 }}
                />
                <Button
                  label="+ Monthly SIP"
                  variant="secondary"
                  onPress={() => handleOpenAddPlan('monthly')}
                  style={{ flex: 1 }}
                />
              </View>

              <View style={[styles.metricsGrid, { marginTop: spacing.lg }]}>
                <View style={styles.metricCol}>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Current Value
                  </Text>
                  <AmountText
                    amountPaise={portfolio.totalCurrentValuePaise}
                    variant="title"
                    splitDecimals
                    color={colors.text}
                    style={{ marginTop: 2 }}
                  />
                </View>
                <View style={[styles.metricCol, { alignItems: 'flex-end' }]}>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    Total Gain ({portfolio.gainPercent >= 0 ? '+' : ''}
                    {portfolio.gainPercent}%)
                  </Text>
                  <AmountText
                    amountPaise={portfolio.gainPaise}
                    showPlusSign
                    variant="heading"
                    color={
                      portfolio.gainPaise >= 0 ? colors.success : colors.danger
                    }
                    style={{ marginTop: 4 }}
                  />
                </View>
              </View>

              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: spacing.sm },
                ]}
              >
                Total invested: {formatCurrency(portfolio.totalInvestedPaise)}
                {plannedMonthlyInvestPaise > 0
                  ? ` • Planned: ${formatCurrency(plannedMonthlyInvestPaise)}/mo`
                  : ''}
              </Text>
            </Card>

            {/* Allocation Donut */}
            {portfolio.allocationSlices.length > 0 ? (
              <Card glass>
                <Text style={[typography.heading, { color: colors.text }]}>
                  Asset Allocation
                </Text>
                <View style={{ alignItems: 'center', marginTop: spacing.md }}>
                  <DonutChart
                    slices={portfolio.allocationSlices.map((s) => ({
                      id: s.type,
                      label: s.label,
                      value: s.valuePaise,
                      color: s.color,
                    }))}
                    centerTitle={formatCurrency(
                      portfolio.totalCurrentValuePaise
                    )}
                    centerSubtitle="Portfolio"
                  />
                </View>

                <View style={{ marginTop: spacing.md, gap: 6 }}>
                  {portfolio.allocationSlices.map((slice) => (
                    <View key={slice.type} style={styles.rowBetween}>
                      <View style={styles.rowCenter}>
                        <View
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 5,
                            backgroundColor: slice.color,
                            marginRight: 8,
                          }}
                        />
                        <Text style={[typography.bodyMedium, { color: colors.text }]}>
                          {slice.label} ({slice.percent}%)
                        </Text>
                      </View>
                      <AmountText
                        amountPaise={slice.valuePaise}
                        variant="bodySemibold"
                        color={colors.text}
                      />
                    </View>
                  ))}
                </View>
              </Card>
            ) : null}

            {/* Holdings & Manual Invest Plans List */}
            <Card glass>
              <Text style={[typography.heading, { color: colors.text }]}>
                Invest Plans & Holdings ({holdings.length})
              </Text>

              {holdings.length > 0 ? (
                <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                  {holdings.slice(0, visibleHoldingsLimit).map((h) => {
                    const gain = h.currentValuePaise - h.investedPaise;
                    const meta = HOLDING_TYPE_META[h.type];
                    const scheduleLabel = getInvestmentPlanScheduleLabel(h, now);
                    const isRecurringPlan =
                      h.cadence === 'daily' ||
                      h.cadence === 'monthly' ||
                      Boolean(h.sipDayOfMonth);
                    const currentStatus = isRecurringPlan
                      ? getHoldingPeriodStatus(h, todayIso)
                      : 'pending';
                    const dayStrip =
                      h.cadence === 'daily'
                        ? getHoldingRecentDayStrip(h, 7, todayIso)
                        : [];
                    const monthStrip =
                      isRecurringPlan && h.cadence !== 'daily'
                        ? getHoldingRecentMonthStrip(h, 4, todayIso)
                        : [];

                    const statusBadgeLabel =
                      currentStatus === 'paid'
                        ? h.cadence === 'daily'
                          ? 'Paid Today'
                          : 'Paid This Mo'
                        : currentStatus === 'not_paid'
                          ? 'Not Paid'
                          : 'Pending';
                    const statusBadgeColor =
                      currentStatus === 'paid'
                        ? colors.success
                        : currentStatus === 'not_paid'
                          ? colors.danger
                          : colors.muted;
                    const statusBadgeBg =
                      currentStatus === 'paid'
                        ? colors.successSoft
                        : currentStatus === 'not_paid'
                          ? colors.dangerSoft
                          : colors.surfaceElevated;

                    return (
                      <View
                        key={h.id}
                        style={[
                          styles.historyRow,
                          { borderBottomColor: colors.border },
                        ]}
                      >
                        <View style={styles.tradeRowNoBorder}>
                          <Pressable
                            onPress={() => {
                              setEditingHolding(h);
                              setHoldingSheetOpen(true);
                            }}
                            style={{ flex: 1 }}
                          >
                            <View style={styles.planTitleRow}>
                              <Text
                                style={[
                                  typography.bodySemibold,
                                  { color: colors.text, flexShrink: 1 },
                                ]}
                                numberOfLines={1}
                              >
                                {h.name}
                              </Text>
                              {isRecurringPlan ? (
                                <View
                                  style={[
                                    styles.planStatusPill,
                                    { backgroundColor: statusBadgeBg },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.planStatusText,
                                      { color: statusBadgeColor },
                                    ]}
                                  >
                                    {statusBadgeLabel}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                            <Text
                              style={[
                                typography.caption,
                                { color: colors.muted, marginTop: 2 },
                              ]}
                            >
                              {meta.label}
                              {scheduleLabel ? ` • ${scheduleLabel}` : ''} • Invested{' '}
                              {formatCurrency(h.investedPaise)}
                            </Text>
                          </Pressable>

                          <View style={{ alignItems: 'flex-end', gap: 4 }}>
                            <AmountText
                              amountPaise={h.currentValuePaise}
                              variant="bodySemibold"
                              color={colors.text}
                            />
                            {!isRecurringPlan ? (
                              <AmountText
                                amountPaise={gain}
                                showPlusSign
                                variant="caption"
                                color={gain >= 0 ? colors.success : colors.danger}
                              />
                            ) : null}
                          </View>

                          <Pressable
                            onPress={() => setDeletingHolding(h)}
                            hitSlop={8}
                            style={{ marginLeft: spacing.sm }}
                            accessibilityRole="button"
                            accessibilityLabel={`Delete ${h.name}`}
                          >
                            <Trash2 size={16} color={colors.muted} />
                          </Pressable>
                        </View>

                        {isRecurringPlan ? (
                          <View style={{ marginTop: 8, gap: 8 }}>
                            {/* Quick Paid / Not Paid Toggle for Today / Current Month */}
                            <View style={styles.paidToggleRow}>
                              <Pressable
                                onPress={() =>
                                  void handleSetPlanStatus(
                                    h,
                                    todayIso,
                                    currentStatus === 'paid' ? 'pending' : 'paid'
                                  )
                                }
                                accessibilityRole="button"
                                accessibilityLabel={`Mark ${h.name} paid`}
                                style={[
                                  styles.paidToggleBtn,
                                  {
                                    backgroundColor:
                                      currentStatus === 'paid'
                                        ? colors.successSoft
                                        : colors.surfaceElevated,
                                    borderColor:
                                      currentStatus === 'paid'
                                        ? colors.success
                                        : colors.border,
                                  },
                                ]}
                              >
                                <Check
                                  size={13}
                                  color={
                                    currentStatus === 'paid'
                                      ? colors.success
                                      : colors.muted
                                  }
                                />
                                <Text
                                  style={[
                                    styles.paidToggleText,
                                    {
                                      color:
                                        currentStatus === 'paid'
                                          ? colors.success
                                          : colors.text,
                                    },
                                  ]}
                                >
                                  Paid
                                </Text>
                              </Pressable>

                              <Pressable
                                onPress={() =>
                                  void handleSetPlanStatus(
                                    h,
                                    todayIso,
                                    currentStatus === 'not_paid'
                                      ? 'pending'
                                      : 'not_paid'
                                  )
                                }
                                accessibilityRole="button"
                                accessibilityLabel={`Mark ${h.name} not paid`}
                                style={[
                                  styles.paidToggleBtn,
                                  {
                                    backgroundColor:
                                      currentStatus === 'not_paid'
                                        ? colors.dangerSoft
                                        : colors.surfaceElevated,
                                    borderColor:
                                      currentStatus === 'not_paid'
                                        ? colors.danger
                                        : colors.border,
                                  },
                                ]}
                              >
                                <X
                                  size={13}
                                  color={
                                    currentStatus === 'not_paid'
                                      ? colors.danger
                                      : colors.muted
                                  }
                                />
                                <Text
                                  style={[
                                    styles.paidToggleText,
                                    {
                                      color:
                                        currentStatus === 'not_paid'
                                          ? colors.danger
                                          : colors.text,
                                    },
                                  ]}
                                >
                                  Not Paid
                                </Text>
                              </Pressable>
                            </View>

                            {/* Daily 7-Day Interactive Strip (tap any day to mark Paid / Not Paid) */}
                            {dayStrip.length > 0 ? (
                              <View style={styles.stripRow}>
                                {dayStrip.map((d) => {
                                  const pillBg =
                                    d.status === 'paid'
                                      ? colors.successSoft
                                      : d.status === 'not_paid'
                                        ? colors.dangerSoft
                                        : colors.surfaceElevated;
                                  const pillBorder =
                                    d.status === 'paid'
                                      ? colors.success
                                      : d.status === 'not_paid'
                                        ? colors.danger
                                        : d.isToday
                                          ? colors.periwinkle
                                          : colors.border;
                                  const pillText =
                                    d.status === 'paid'
                                      ? colors.success
                                      : d.status === 'not_paid'
                                        ? colors.danger
                                        : colors.muted;
                                  return (
                                    <Pressable
                                      key={d.dateIso}
                                      onPress={() =>
                                        handleCycleStripStatus(h, d.dateIso, d.status)
                                      }
                                      accessibilityRole="button"
                                      accessibilityLabel={`${d.dateIso} ${d.status}`}
                                      style={[
                                        styles.dayStripCell,
                                        {
                                          backgroundColor: pillBg,
                                          borderColor: pillBorder,
                                        },
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.dayStripNum,
                                          { color: colors.text },
                                        ]}
                                      >
                                        {d.dayNumber}
                                      </Text>
                                      <Text
                                        style={[
                                          styles.dayStripState,
                                          { color: pillText },
                                        ]}
                                      >
                                        {d.status === 'paid'
                                          ? '✓'
                                          : d.status === 'not_paid'
                                            ? '✕'
                                            : '•'}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            ) : null}

                            {/* Monthly SIP 4-Month Interactive Strip */}
                            {monthStrip.length > 0 ? (
                              <View style={styles.stripRow}>
                                {monthStrip.map((m) => {
                                  const pillBg =
                                    m.status === 'paid'
                                      ? colors.successSoft
                                      : m.status === 'not_paid'
                                        ? colors.dangerSoft
                                        : colors.surfaceElevated;
                                  const pillBorder =
                                    m.status === 'paid'
                                      ? colors.success
                                      : m.status === 'not_paid'
                                        ? colors.danger
                                        : m.isCurrentMonth
                                          ? colors.periwinkle
                                          : colors.border;
                                  const pillText =
                                    m.status === 'paid'
                                      ? colors.success
                                      : m.status === 'not_paid'
                                        ? colors.danger
                                        : colors.muted;
                                  return (
                                    <Pressable
                                      key={m.monthKey}
                                      onPress={() =>
                                        handleCycleStripStatus(
                                          h,
                                          m.dateIso,
                                          m.status
                                        )
                                      }
                                      accessibilityRole="button"
                                      accessibilityLabel={`${m.label} ${m.status}`}
                                      style={[
                                        styles.monthStripCell,
                                        {
                                          backgroundColor: pillBg,
                                          borderColor: pillBorder,
                                        },
                                      ]}
                                    >
                                      <Text
                                        style={[
                                          styles.dayStripNum,
                                          { color: pillText },
                                        ]}
                                      >
                                        {m.label}{' '}
                                        {m.status === 'paid'
                                          ? '✓'
                                          : m.status === 'not_paid'
                                            ? '✕'
                                            : '•'}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                  {holdings.length > visibleHoldingsLimit ? (
                    <Button
                      label={`Show 25 more (${holdings.length - visibleHoldingsLimit} remaining)`}
                      variant="secondary"
                      fullWidth
                      onPress={() =>
                        setVisibleHoldingsLimit((prev) => prev + 25)
                      }
                    />
                  ) : null}
                </View>
              ) : (
                <View style={{ marginTop: spacing.md }}>
                  <EmptyState
                    title="No invest plans or holdings yet"
                    description="Manually add your bank Daily Invest Plan, Monthly SIPs, Mutual Funds, FDs, RDs, Gold, or PPF here."
                    actionLabel="Add Daily Plan"
                    onAction={() => handleOpenAddPlan('daily')}
                  />
                </View>
              )}
            </Card>
          </>
        )}

        <View style={[styles.rowCenter, { paddingHorizontal: 4 }]}>
          <ShieldAlert size={13} color={colors.muted} />
          <Text
            style={[
              typography.caption,
              { color: colors.muted, marginLeft: 6, fontSize: 11 },
            ]}
          >
            Educational tracker only. Budgeto does not provide buy or sell
            investment advice.
          </Text>
        </View>
      </ScrollView>

      <AddTradeSheet
        visible={tradeSheetOpen}
        onClose={() => {
          setTradeSheetOpen(false);
          setEditingTrade(null);
        }}
        editingTrade={editingTrade}
        onSaved={(t) => {
          const pnlText = `${t.realizedPnlPaise >= 0 ? '+' : ''}${formatCurrency(
            t.realizedPnlPaise
          )}`;
          if (
            notionStatus?.connected &&
            notionStatus.autoSync &&
            authToken &&
            apiBaseUrl &&
            !t.id.startsWith('notion-')
          ) {
            setToast(`Logged ${t.symbol} (${pnlText}) — syncing to Notion...`);
            void pushTradesToNotionBackend({
              baseUrl: apiBaseUrl,
              token: authToken,
              trades: [t],
            }).then((res) => {
              if (res.ok && res.data.created[0]?.notionPageId) {
                void upsertTrade({
                  ...t,
                  id: `notion-${res.data.created[0].notionPageId.replace(/-/g, '')}`,
                });
                setToast(`Logged ${t.symbol} (${pnlText}) & saved to Notion`);
              } else if (!res.ok) {
                setToast(`Logged ${t.symbol} (${pnlText}) • Notion: ${res.error}`);
              }
            });
          } else {
            setToast(`Logged ${t.symbol} (${pnlText})`);
          }
        }}
      />

      <NotionJournalSheet
        visible={notionSheetOpen}
        onClose={() => setNotionSheetOpen(false)}
        notionStatus={notionStatus}
        onStatusChanged={setNotionStatus}
        onSynced={(msg) => setToast(msg)}
      />

      <AddHoldingSheet
        visible={holdingSheetOpen}
        onClose={() => {
          setHoldingSheetOpen(false);
          setEditingHolding(null);
        }}
        editingHolding={editingHolding}
        defaultCadence={defaultHoldingCadence}
        onSaved={(h) => setToast(`Saved investment plan: ${h.name}`)}
      />

      <WithdrawProfitSheet
        visible={withdrawSheetOpen}
        onClose={() => setWithdrawSheetOpen(false)}
        suggestedPaise={analytics.monthPnlPaise > 0 ? analytics.monthPnlPaise : 0}
        onWithdrawn={(msg) => setToast(msg)}
      />

      <TradingLimitsSheet
        visible={limitsSheetOpen}
        onClose={() => setLimitsSheetOpen(false)}
        onSaved={(msg) => setToast(msg)}
      />

      <ConfirmDialog
        visible={deletingTrade !== null}
        title="Delete trade?"
        message={`Remove ${deletingTrade?.symbol ?? 'this trade'} from your journal?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeletingTrade(null)}
        onConfirm={async () => {
          if (deletingTrade) {
            await deleteTrade(deletingTrade.id);
            setToast('Trade deleted');
          }
          setDeletingTrade(null);
        }}
      />

      <ConfirmDialog
        visible={deletingHolding !== null}
        title="Delete holding?"
        message={`Remove ${deletingHolding?.name ?? 'this holding'} from your portfolio?`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeletingHolding(null)}
        onConfirm={async () => {
          if (deletingHolding) {
            await deleteHolding(deletingHolding.id);
            setToast('Holding deleted');
          }
          setDeletingHolding(null);
        }}
      />

      <Snackbar
        visible={toast !== null}
        message={toast ?? ''}
        onDismiss={() => setToast(null)}
        tone="success"
      />
    </LuxuryCanvas>
  );
}

const styles = StyleSheet.create({
  rowStart: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  metricCol: {
    flex: 1,
  },
  kpiGridRow: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiTile: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  barsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
  },
  barTrack: {
    height: 60,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  tradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  historyRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  historyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  historySymbolWrap: {
    flex: 1,
    minWidth: 0,
  },
  historyRightWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 10,
  },
  historyMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  miniBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  miniBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  filterChipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  customRangeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  customRangeInputsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dateInput: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 4,
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notionHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  notionHeaderBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  tradeRowNoBorder: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  planTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  planStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  planStatusText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  paidToggleRow: {
    flexDirection: 'row',
    gap: 8,
  },
  paidToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  paidToggleText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  stripRow: {
    flexDirection: 'row',
    gap: 5,
  },
  dayStripCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  monthStripCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  dayStripNum: {
    fontSize: 11,
    fontWeight: '700',
  },
  dayStripState: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
});

