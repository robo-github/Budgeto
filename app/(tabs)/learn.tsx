import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, Chip } from '@/components';
import { useAppTheme } from '@/theme';

export default function LearnScreen() {
  const { colors, typography, spacing } = useAppTheme();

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
        <Text style={[typography.title, { color: colors.text }]}>
          Grow your money
        </Text>
        <Text style={[typography.body, { color: colors.muted, marginTop: 4 }]}>
          Investing basics & Compound / SIP / FD calculators arrive in Milestone 7
        </Text>

        <Card style={{ marginTop: spacing.xl }}>
          <View style={styles.chipRow}>
            <Chip label="Low Risk" selected accentColor={colors.success} />
            <Chip label="Learning Only" />
          </View>
          <Text
            style={[
              typography.heading,
              { color: colors.text, marginTop: spacing.md },
            ]}
          >
            Emergency Fund
          </Text>
          <Text
            style={[
              typography.body,
              { color: colors.muted, marginTop: spacing.xs },
            ]}
          >
            Plain-English guides and interactive calculators will live here. This is
            for learning only and not financial advice.
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
});

