import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, SegmentedControl, Skeleton } from '@/components';
import { useAppTheme } from '@/theme';

export default function InsightsScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const [period, setPeriod] = useState<'month' | '6m'>('month');

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.md,
          paddingBottom: spacing.xxxl,
        }}
      >
        <Text style={[typography.title, { color: colors.text }]}>Insights</Text>
        <Text style={[typography.body, { color: colors.muted, marginTop: 4 }]}>
          Charts, smart tips & CSV/PDF reports arrive in Milestone 6
        </Text>

        <SegmentedControl
          value={period}
          onChange={setPeriod}
          options={[
            { label: 'This Month', value: 'month' },
            { label: '6-Month Trend', value: '6m' },
          ]}
          style={{ marginTop: spacing.xl }}
        />

        <Card style={{ marginTop: spacing.lg }}>
          <Text style={[typography.heading, { color: colors.text }]}>
            {period === 'month' ? 'Monthly Summary' : '6-Month Trend'}
          </Text>
          <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
            <Skeleton height={22} width="65%" />
            <Skeleton height={120} />
            <Skeleton height={16} width="80%" />
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
});

