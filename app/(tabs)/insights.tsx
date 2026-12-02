import { LinearGradient } from 'expo-linear-gradient';
import { BarChart3, Sparkles, TrendingUp } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AmountText,
  Card,
  GlassSurface,
  LuxuryCanvas,
  SegmentedControl,
  Skeleton,
} from '@/components';
import { toISODateString, toMonthKey } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function InsightsScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const [period, setPeriod] = useState<'month' | '6m'>('month');

  const incomes = useFinanceStore((s) => s.incomes);
  const expenses = useFinanceStore((s) => s.expenses);

  const now = useMemo(() => new Date(), []);
  const currentMonthKey = toMonthKey(toISODateString(now));

  const stats = useMemo(() => {
    const monthInflow = incomes
      .filter((i) => toMonthKey(i.date) === currentMonthKey)
      .reduce((sum, i) => sum + i.amountPaise, 0);
    const monthOutflow = expenses
      .filter((e) => toMonthKey(e.date) === currentMonthKey)
      .reduce((sum, e) => sum + e.amountPaise, 0);
    const totalInflow = incomes.reduce((sum, i) => sum + i.amountPaise, 0);
    const totalOutflow = expenses.reduce((sum, e) => sum + e.amountPaise, 0);

    const inflow = period === 'month' ? monthInflow : totalInflow;
    const outflow = period === 'month' ? monthOutflow : totalOutflow;
    const net = Math.max(0, inflow - outflow);
    const savingsRate =
      inflow > 0 ? Math.max(0, Math.round(((inflow - outflow) / inflow) * 100)) : 0;

    return { inflow, outflow, net, savingsRate };
  }, [incomes, expenses, currentMonthKey, period]);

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
                  {period === 'month' ? 'This month net retained' : 'All-time net retained'}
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
                  {period === 'month' ? 'Monthly Cashflow Breakdown' : '6-Month Cashflow Trend'}
                </Text>
              </View>
            </View>
            <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
              <Skeleton height={20} width="60%" />
              <Skeleton height={116} />
              <Skeleton height={16} width="78%" />
            </View>
          </Card>

          <Card glass>
            <View style={styles.cardHeaderRow}>
              <View style={styles.titleCluster}>
                <Sparkles size={18} color={colors.emis} />
                <Text
                  style={[
                    typography.heading,
                    { color: colors.text, marginLeft: 8 },
                  ]}
                >
                  Smart Tips & Reports
                </Text>
              </View>
            </View>
            <Text
              style={[
                typography.body,
                { color: colors.muted, marginTop: spacing.xs },
              ]}
            >
              Interactive spending trends, rule-based money insights, and one-tap
              CSV / PDF exports arrive in Milestone 8.
            </Text>
          </Card>
        </View>
      </ScrollView>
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
});
