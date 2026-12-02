import { LinearGradient } from 'expo-linear-gradient';
import {
  BarChart3,
  Download,
  FileText,
  Sparkles,
  TrendingUp,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AmountText,
  Button,
  Card,
  DonutChart,
  EmptyState,
  GlassSurface,
  LineChart,
  LuxuryCanvas,
  SegmentedControl,
  Snackbar,
} from '@/components';
import {
  buildMonthlyTrendSeries,
  buildSummaryReportHtml,
  buildTransactionsCsv,
  computeCategoryBreakdown,
  generateSmartInsights,
  getRecentMonthKeys,
} from '@/lib/calculations';
import { exportCsvReport, exportPdfReport } from '@/lib/export/reports';
import { formatCurrency, toISODateString, toMonthKey } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function InsightsScreen() {
  const { colors, typography, spacing, radii } = useAppTheme();
  const [period, setPeriod] = useState<'month' | '6m'>('month');
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const settings = useFinanceStore((s) => s.settings);
  const buckets = useFinanceStore((s) => s.buckets);
  const categories = useFinanceStore((s) => s.categories);
  const incomes = useFinanceStore((s) => s.incomes);
  const expenses = useFinanceStore((s) => s.expenses);
  const loans = useFinanceStore((s) => s.loans);
  const goals = useFinanceStore((s) => s.goals);

  const now = useMemo(() => new Date(), []);
  const currentMonthKey = toMonthKey(toISODateString(now));

  const sixMonthKeys = useMemo(
    () => getRecentMonthKeys(currentMonthKey, 6),
    [currentMonthKey]
  );

  const trendSeries = useMemo(
    () =>
      buildMonthlyTrendSeries({
        incomes,
        expenses,
        anchorMonthKey: currentMonthKey,
        monthsCount: 6,
      }),
    [incomes, expenses, currentMonthKey]
  );

  const stats = useMemo(() => {
    const activeKeys =
      period === 'month' ? new Set([currentMonthKey]) : new Set(sixMonthKeys);
    const inflow = incomes
      .filter((i) => activeKeys.has(toMonthKey(i.date)))
      .reduce((sum, i) => sum + i.amountPaise, 0);
    const outflow = expenses
      .filter((e) => activeKeys.has(toMonthKey(e.date)))
      .reduce((sum, e) => sum + e.amountPaise, 0);
    const net = Math.max(0, inflow - outflow);
    const savingsRate =
      inflow > 0
        ? Math.max(0, Math.round(((inflow - outflow) / inflow) * 100))
        : 0;

    return { inflow, outflow, net, savingsRate };
  }, [incomes, expenses, currentMonthKey, sixMonthKeys, period]);

  const categoryBreakdown = useMemo(
    () =>
      computeCategoryBreakdown({
        expenses,
        categories,
        monthKeys: period === 'month' ? [currentMonthKey] : sixMonthKeys,
      }),
    [expenses, categories, period, currentMonthKey, sixMonthKeys]
  );

  const smartTips = useMemo(
    () =>
      generateSmartInsights({
        incomes,
        expenses,
        buckets,
        categories,
        loans,
        goals,
        currentMonthKey,
      }),
    [incomes, expenses, buckets, categories, loans, goals, currentMonthKey]
  );

  const maxBarPaise = useMemo(
    () =>
      Math.max(
        1,
        ...trendSeries.map((pt) => Math.max(pt.incomePaise, pt.expensePaise))
      ),
    [trendSeries]
  );

  const handleExportCsv = async () => {
    setExporting('csv');
    try {
      const csv = buildTransactionsCsv({ incomes, expenses, buckets, categories });
      const ok = await exportCsvReport(`budgeto-${currentMonthKey}.csv`, csv);
      setToast(
        ok ? 'CSV report exported' : 'Sharing is unavailable on this device'
      );
    } catch {
      setToast('Could not export CSV');
    } finally {
      setExporting(null);
    }
  };

  const handleExportPdf = async () => {
    setExporting('pdf');
    try {
      const html = buildSummaryReportHtml({
        userName: settings.userName,
        monthLabel: period === 'month' ? currentMonthKey : 'Last 6 Months',
        inflowPaise: stats.inflow,
        outflowPaise: stats.outflow,
        savingsRatePercent: stats.savingsRate,
        topCategories: categoryBreakdown,
        insights: smartTips,
      });
      const ok = await exportPdfReport(html);
      setToast(
        ok ? 'PDF summary ready' : 'Sharing is unavailable on this device'
      );
    } catch {
      setToast('Could not generate PDF');
    } finally {
      setExporting(null);
    }
  };

  return (
    <LuxuryCanvas>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          colors={[
            colors.heroDeepStart,
            colors.heroCobaltMid,
            colors.heroVioletEnd,
            '#181247',
          ]}
          locations={[0, 0.42, 0.78, 1]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={styles.heroHeader}
        >
          <SafeAreaView edges={['top']}>
            <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md }}>
              <View style={styles.headerTop}>
                <View>
                  <Text style={[typography.title, { color: colors.white }]}>
                    Insights
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.periwinkle, marginTop: 2 },
                    ]}
                  >
                    Cashflow intelligence & savings rate
                  </Text>
                </View>

                <GlassSurface
                  tone="hero"
                  borderRadius={999}
                  contentStyle={styles.heroPillInner}
                >
                  <TrendingUp size={14} color={colors.periwinkle} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.white, marginLeft: 6 },
                    ]}
                  >
                    {stats.savingsRate}% saved
                  </Text>
                </GlassSurface>
              </View>

              <View style={styles.heroCenter}>
                <Text
                  style={[
                    typography.bodyMedium,
                    { color: 'rgba(255,255,255,0.76)' },
                  ]}
                >
                  {period === 'month'
                    ? 'This month net retained'
                    : '6-month net retained'}
                </Text>
                <AmountText
                  amountPaise={stats.net}
                  variant="display"
                  color={colors.white}
                  splitDecimals
                  animate
                  style={{ marginTop: 4 }}
                />
              </View>

              <GlassSurface
                tone="hero"
                borderRadius={20}
                style={{ marginTop: spacing.lg }}
                contentStyle={styles.heroGlassCardInner}
              >
                <View style={styles.heroStatCol}>
                  <Text
                    style={[
                      typography.caption,
                      { color: 'rgba(255,255,255,0.7)' },
                    ]}
                  >
                    TOTAL INFLOW
                  </Text>
                  <AmountText
                    amountPaise={stats.inflow}
                    variant="heading"
                    color={colors.white}
                    compact
                    style={{ marginTop: 2 }}
                  />
                </View>
                <View style={[styles.heroStatCol, { alignItems: 'flex-end' }]}>
                  <Text
                    style={[
                      typography.caption,
                      { color: 'rgba(255,255,255,0.7)' },
                    ]}
                  >
                    TOTAL SPENT
                  </Text>
                  <AmountText
                    amountPaise={stats.outflow}
                    variant="heading"
                    color={colors.periwinkle}
                    compact
                    style={{ marginTop: 2 }}
                  />
                </View>
              </GlassSurface>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <View
          style={{
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.lg,
            gap: spacing.md,
          }}
        >
          <SegmentedControl
            value={period}
            onChange={setPeriod}
            options={[
              { label: 'This Month', value: 'month' },
              { label: '6-Month Trend', value: '6m' },
            ]}
          />

          {/* 6-Month Cashflow Chart */}
          <Card glass>
            <View style={styles.cardHeaderRow}>
              <View style={styles.titleCluster}>
                <BarChart3 size={18} color={colors.primary} />
                <Text
                  style={[
                    typography.heading,
                    { color: colors.text, marginLeft: 8 },
                  ]}
                >
                  {period === 'month'
                    ? 'Net Savings Trajectory'
                    : '6-Month Income vs Spend'}
                </Text>
              </View>
            </View>

            {period === 'month' ? (
              <View style={{ marginTop: spacing.md }}>
                <LineChart
                  data={trendSeries.map((pt) => ({
                    label: pt.label,
                    value: pt.savingsPaise,
                  }))}
                  lineColor={colors.success}
                />
              </View>
            ) : (
              <View style={[styles.groupedBars, { marginTop: spacing.lg }]}>
                {trendSeries.map((pt) => {
                  const incH =
                    pt.incomePaise > 0
                      ? Math.max(8, Math.round((pt.incomePaise / maxBarPaise) * 72))
                      : 4;
                  const expH =
                    pt.expensePaise > 0
                      ? Math.max(8, Math.round((pt.expensePaise / maxBarPaise) * 72))
                      : 4;
                  return (
                    <View key={pt.monthKey} style={styles.monthGroupCol}>
                      <View style={styles.barPair}>
                        <View
                          style={{
                            width: 10,
                            height: incH,
                            backgroundColor: colors.success,
                            borderRadius: radii.sm,
                          }}
                        />
                        <View
                          style={{
                            width: 10,
                            height: expH,
                            backgroundColor: colors.primary,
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
                        {pt.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </Card>

          {/* Category Breakdown */}
          <Card glass>
            <Text style={[typography.heading, { color: colors.text }]}>
              Spending by Category
            </Text>

            {categoryBreakdown.length > 0 ? (
              <>
                <View style={{ alignItems: 'center', marginTop: spacing.md }}>
                  <DonutChart
                    slices={categoryBreakdown.slice(0, 6).map((c) => ({
                      id: c.categoryId,
                      label: c.categoryName,
                      value: c.totalPaise,
                      color: c.color,
                    }))}
                    centerTitle={formatCurrency(stats.outflow)}
                    centerSubtitle="Total spent"
                  />
                </View>

                <View style={{ marginTop: spacing.md, gap: 8 }}>
                  {categoryBreakdown.slice(0, 6).map((cat) => (
                    <View key={cat.categoryId} style={styles.cardHeaderRow}>
                      <View style={styles.titleCluster}>
                        <View
                          style={{
                            width: 10,
                            height: 10,
                            borderRadius: 5,
                            backgroundColor: cat.color,
                            marginRight: 8,
                          }}
                        />
                        <Text style={[typography.bodyMedium, { color: colors.text }]}>
                          {cat.categoryName} ({cat.percent}%)
                        </Text>
                      </View>
                      <AmountText
                        amountPaise={cat.totalPaise}
                        variant="bodySemibold"
                        color={colors.text}
                      />
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <View style={{ marginTop: spacing.md }}>
                <EmptyState
                  title="No spending recorded"
                  description="Log expenses to see category shares and spending trends."
                />
              </View>
            )}
          </Card>

          {/* Smart Rule-Based Insights */}
          <Card glass>
            <View style={styles.titleCluster}>
              <Sparkles size={18} color={colors.emis} />
              <Text
                style={[
                  typography.heading,
                  { color: colors.text, marginLeft: 8 },
                ]}
              >
                Smart Insights
              </Text>
            </View>
            <View style={{ marginTop: spacing.sm, gap: 8 }}>
              {smartTips.map((tip, idx) => (
                <Text
                  key={idx}
                  style={[typography.body, { color: colors.muted }]}
                >
                  • {tip}
                </Text>
              ))}
            </View>
          </Card>

          {/* Export CSV / PDF */}
          <Card glass>
            <Text style={[typography.heading, { color: colors.text }]}>
              Export Reports
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: 4 },
              ]}
            >
              Download a full spreadsheet CSV or printable PDF financial summary
              generated offline on your device.
            </Text>

            <View style={[styles.exportRow, { marginTop: spacing.md }]}>
              <Button
                label="Export CSV"
                variant="secondary"
                loading={exporting === 'csv'}
                leftIcon={<Download size={16} color={colors.primary} />}
                onPress={() => void handleExportCsv()}
                style={{ flex: 1 }}
              />
              <Button
                label="Export PDF"
                variant="secondary"
                loading={exporting === 'pdf'}
                leftIcon={<FileText size={16} color={colors.primary} />}
                onPress={() => void handleExportPdf()}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </ScrollView>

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
  heroHeader: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    paddingBottom: 22,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(151, 178, 255, 0.14)',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroPillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  heroCenter: {
    alignItems: 'center',
    marginTop: 18,
  },
  heroGlassCardInner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  heroStatCol: {
    flex: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  groupedBars: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  monthGroupCol: {
    flex: 1,
    alignItems: 'center',
  },
  barPair: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    height: 76,
  },
  exportRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
