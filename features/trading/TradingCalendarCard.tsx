import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  buildMonthlyTradeCalendar,
  shiftMonthKey,
  TradingCalendarDay,
} from '@/lib/calculations';
import { formatCompactCurrency, formatCurrency } from '@/lib/formatters';
import { useAppTheme } from '@/theme';
import { TradeEntry } from '@/types';

const WEEKDAY_HEADERS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

const FULL_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatCalendarDayFullLabel(dateIso: string): string {
  const [yStr = '2026', mStr = '01', dStr = '01'] = dateIso.split('-');
  const y = Number.parseInt(yStr, 10) || 2026;
  const m = (Number.parseInt(mStr, 10) || 1) - 1;
  const d = Number.parseInt(dStr, 10) || 1;
  const dt = new Date(Date.UTC(y, m, d));
  const wd = FULL_WEEKDAYS[dt.getUTCDay()] ?? '';
  const mon = SHORT_MONTHS[m] ?? mStr;
  return `${wd}, ${mon} ${d}, ${y}`;
}

function formatCellPnl(paise: number): string {
  if (paise === 0) return '₹0';
  const compact = formatCompactCurrency(paise);
  return paise > 0 ? `+${compact}` : compact;
}

interface TradingCalendarCardProps {
  trades: TradeEntry[];
  monthKey: string;
  currentMonthKey: string;
  onChangeMonth: (nextMonthKey: string) => void;
  onSelectTrade?: (trade: TradeEntry) => void;
}

export function TradingCalendarCard({
  trades,
  monthKey,
  currentMonthKey,
  onChangeMonth,
  onSelectTrade,
}: TradingCalendarCardProps) {
  const { typography, spacing } = useAppTheme();
  const [selectedDateIso, setSelectedDateIso] = useState<string | null>(null);

  const calendar = useMemo(
    () => buildMonthlyTradeCalendar({ trades, monthKey }),
    [trades, monthKey]
  );

  const selectedDay: TradingCalendarDay | null = useMemo(() => {
    if (!selectedDateIso) return null;
    for (const week of calendar.weeks) {
      for (const cell of week) {
        if (cell && cell.dateIso === selectedDateIso) {
          return cell;
        }
      }
    }
    return null;
  }, [calendar, selectedDateIso]);

  const handleSelectMonth = (nextKey: string) => {
    setSelectedDateIso(null);
    onChangeMonth(nextKey);
  };

  return (
    <View style={[styles.shell, { padding: spacing.lg }]}>
      {/* Month Navigation Row */}
      <View style={styles.headerTopRow}>
        <View style={styles.navGroup}>
          <Pressable
            onPress={() => handleSelectMonth(shiftMonthKey(calendar.monthKey, -1))}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            style={styles.navBtn}
          >
            <ChevronLeft size={16} color="#E2E8F0" />
          </Pressable>

          <Text style={[typography.heading, styles.monthTitle]} numberOfLines={1}>
            {calendar.monthLabel}
          </Text>

          <Pressable
            onPress={() => handleSelectMonth(shiftMonthKey(calendar.monthKey, 1))}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            style={styles.navBtn}
          >
            <ChevronRight size={16} color="#E2E8F0" />
          </Pressable>
        </View>

        <Pressable
          onPress={() => handleSelectMonth(currentMonthKey)}
          disabled={calendar.monthKey === currentMonthKey}
          accessibilityRole="button"
          accessibilityLabel="Jump to current month"
          style={[
            styles.currentPill,
            calendar.monthKey === currentMonthKey && styles.currentPillMuted,
          ]}
        >
          <Text
            style={[
              styles.currentPillText,
              calendar.monthKey === currentMonthKey && { color: '#64748B' },
            ]}
          >
            Current
          </Text>
        </Pressable>
      </View>

      {/* Month Net P/L, Gross P/L, and Trades Summary Bar */}
      <View style={styles.summaryStrip}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Net P/L</Text>
          <Text
            style={[
              styles.summaryValue,
              {
                color:
                  calendar.netPnlPaise > 0
                    ? '#10B981'
                    : calendar.netPnlPaise < 0
                      ? '#F87171'
                      : '#CBD5E1',
              },
            ]}
          >
            {formatCurrency(calendar.netPnlPaise, { showPlusSign: true })}
          </Text>
        </View>

        <View style={styles.summaryDivider} />

        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Gross P/L</Text>
          <Text
            style={[
              styles.summaryValue,
              {
                color:
                  calendar.grossPnlPaise > 0
                    ? '#10B981'
                    : calendar.grossPnlPaise < 0
                      ? '#F87171'
                      : '#CBD5E1',
              },
            ]}
          >
            {formatCurrency(calendar.grossPnlPaise, { showPlusSign: true })}
          </Text>
        </View>

        <View style={styles.summaryDivider} />

        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>Trades</Text>
          <Text style={[styles.summaryValue, { color: '#F8FAFC' }]}>
            {calendar.tradeCount}
          </Text>
        </View>
      </View>

      {/* Weekday Column Headers */}
      <View style={styles.weekdayRow}>
        {WEEKDAY_HEADERS.map((wd) => (
          <View key={wd} style={styles.weekdayCell}>
            <Text style={styles.weekdayText}>{wd}</Text>
          </View>
        ))}
      </View>

      {/* Calendar Weeks Grid */}
      <View style={styles.gridWrap}>
        {calendar.weeks.map((week, wIdx) => (
          <View key={`${calendar.monthKey}-w-${wIdx}`} style={styles.weekRow}>
            {week.map((cell, cIdx) => {
              if (!cell) {
                return (
                  <View
                    key={`empty-${wIdx}-${cIdx}`}
                    style={[styles.dayCell, styles.emptyPadCell]}
                  />
                );
              }

              const hasTrades = cell.tradeCount > 0;
              const isWin = hasTrades && cell.netPnlPaise > 0;
              const isLoss = hasTrades && cell.netPnlPaise < 0;
              const isSelected = selectedDateIso === cell.dateIso;

              const bgStyle = isWin
                ? styles.winCell
                : isLoss
                  ? styles.lossCell
                  : hasTrades
                    ? styles.evenCell
                    : styles.idleCell;

              const accentColor = isWin
                ? '#10B981'
                : isLoss
                  ? '#F87171'
                  : '#94A3B8';

              return (
                <Pressable
                  key={cell.dateIso}
                  onPress={() =>
                    setSelectedDateIso((prev) =>
                      prev === cell.dateIso ? null : cell.dateIso
                    )
                  }
                  style={[
                    styles.dayCell,
                    bgStyle,
                    isSelected && styles.selectedCell,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatCalendarDayFullLabel(cell.dateIso)}, ${cell.tradeCount} trades`}
                >
                  <Text
                    style={[
                      styles.dayNumber,
                      { color: hasTrades ? '#E2E8F0' : '#64748B' },
                    ]}
                  >
                    {cell.day}
                  </Text>

                  {hasTrades ? (
                    <View style={styles.cellStats}>
                      <Text
                        style={[styles.cellCount, { color: accentColor }]}
                        numberOfLines={1}
                      >
                        {cell.tradeCount}
                      </Text>
                      <Text
                        style={[styles.cellPnl, { color: accentColor }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.65}
                      >
                        {formatCellPnl(cell.netPnlPaise)}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {/* Selected Day Popover / Detail Breakdown */}
      {selectedDay ? (
        <View style={styles.detailCard}>
          <View style={styles.detailHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.detailDate}>
                {formatCalendarDayFullLabel(selectedDay.dateIso)}
              </Text>
              <Text style={styles.detailSub}>
                {selectedDay.tradeCount > 0
                  ? `${selectedDay.tradeCount} trade${
                      selectedDay.tradeCount === 1 ? '' : 's'
                    } • Charges ${formatCurrency(selectedDay.chargesPaise)}`
                  : 'No trades logged on this date'}
              </Text>
            </View>
            <Pressable
              onPress={() => setSelectedDateIso(null)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close day breakdown"
              style={styles.detailCloseBtn}
            >
              <X size={14} color="#94A3B8" />
            </Pressable>
          </View>

          {selectedDay.tradeCount > 0 ? (
            <>
              <View style={styles.detailMetricsRow}>
                <View style={styles.detailMetricBox}>
                  <Text style={styles.detailMetricLabel}>Net P&L for day</Text>
                  <Text
                    style={[
                      styles.detailMetricValue,
                      {
                        color:
                          selectedDay.netPnlPaise >= 0 ? '#10B981' : '#F87171',
                      },
                    ]}
                  >
                    {formatCurrency(selectedDay.netPnlPaise, {
                      showPlusSign: true,
                    })}
                  </Text>
                </View>

                <View style={styles.detailMetricBox}>
                  <Text style={styles.detailMetricLabel}>Gross P&L for day</Text>
                  <Text
                    style={[
                      styles.detailMetricValue,
                      {
                        color:
                          selectedDay.grossPnlPaise >= 0 ? '#10B981' : '#F87171',
                      },
                    ]}
                  >
                    {formatCurrency(selectedDay.grossPnlPaise, {
                      showPlusSign: true,
                    })}
                  </Text>
                </View>
              </View>

              <View style={styles.dayTradesList}>
                {selectedDay.trades.map((tr) => {
                  const pnlColor =
                    tr.realizedPnlPaise >= 0 ? '#10B981' : '#F87171';
                  return (
                    <Pressable
                      key={tr.id}
                      onPress={() => onSelectTrade?.(tr)}
                      style={styles.dayTradeRow}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.dayTradeSymbol} numberOfLines={1}>
                          {tr.symbol}
                        </Text>
                        <Text style={styles.dayTradeMeta}>
                          {tr.side.toUpperCase()} • {tr.tag} • Qty {tr.quantity}
                        </Text>
                      </View>
                      <Text style={[styles.dayTradePnl, { color: pnlColor }]}>
                        {formatCurrency(tr.realizedPnlPaise, {
                          showPlusSign: true,
                        })}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    backgroundColor: '#0A0D18',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1E253B',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  navGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  navBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#13192B',
    borderWidth: 1,
    borderColor: '#252F4B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    color: '#F8FAFC',
    fontSize: 16,
    flexShrink: 1,
  },
  currentPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#13192B',
    borderWidth: 1,
    borderColor: '#2B3657',
  },
  currentPillMuted: {
    opacity: 0.6,
  },
  currentPillText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#0F1424',
    borderWidth: 1,
    borderColor: '#1B2238',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryLabel: {
    color: '#7D89A8',
    fontSize: 11,
    fontWeight: '600',
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  summaryDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#1E2640',
  },
  weekdayRow: {
    flexDirection: 'row',
    marginTop: 12,
    marginBottom: 6,
    gap: 4,
  },
  weekdayCell: {
    flex: 1,
    alignItems: 'center',
  },
  weekdayText: {
    color: '#7884A3',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  gridWrap: {
    gap: 4,
  },
  weekRow: {
    flexDirection: 'row',
    gap: 4,
  },
  dayCell: {
    flex: 1,
    minHeight: 54,
    borderRadius: 8,
    padding: 4,
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  emptyPadCell: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
  },
  idleCell: {
    backgroundColor: '#0F1320',
    borderColor: '#192036',
  },
  winCell: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(16, 185, 129, 0.52)',
  },
  lossCell: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
    borderColor: 'rgba(239, 68, 68, 0.48)',
  },
  evenCell: {
    backgroundColor: 'rgba(148, 163, 184, 0.14)',
    borderColor: 'rgba(148, 163, 184, 0.4)',
  },
  selectedCell: {
    borderColor: '#E2E8F0',
    borderWidth: 1.5,
  },
  dayNumber: {
    fontSize: 10,
    fontWeight: '600',
  },
  cellStats: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 2,
  },
  cellCount: {
    fontSize: 10,
    fontWeight: '700',
  },
  cellPnl: {
    fontSize: 9.5,
    fontWeight: '700',
    marginTop: 1,
  },
  detailCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#13192B',
    borderWidth: 1,
    borderColor: '#2A3554',
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  detailDate: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
  detailSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  detailCloseBtn: {
    padding: 4,
    borderRadius: 6,
    backgroundColor: '#1C243D',
  },
  detailMetricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  detailMetricBox: {
    flex: 1,
    padding: 8,
    borderRadius: 8,
    backgroundColor: '#0C101C',
    borderWidth: 1,
    borderColor: '#1D253E',
  },
  detailMetricLabel: {
    color: '#8D99B8',
    fontSize: 10.5,
    fontWeight: '600',
  },
  detailMetricValue: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  dayTradesList: {
    marginTop: 10,
    gap: 6,
  },
  dayTradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#0C101C',
  },
  dayTradeSymbol: {
    color: '#F1F5F9',
    fontSize: 12.5,
    fontWeight: '700',
  },
  dayTradeMeta: {
    color: '#7D89A8',
    fontSize: 11,
    marginTop: 1,
  },
  dayTradePnl: {
    fontSize: 12.5,
    fontWeight: '700',
    marginLeft: 8,
  },
});
