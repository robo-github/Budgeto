import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, GoalCard } from '@/components';
import { useAppTheme } from '@/theme';

export default function GoalsScreen() {
  const router = useRouter();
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
        <Text style={[typography.title, { color: colors.text }]}>Goals</Text>
        <Text style={[typography.body, { color: colors.muted, marginTop: 4 }]}>
          Automatic priority allocation & emergency fund tracking (M5)
        </Text>

        <View style={{ marginTop: spacing.xl, gap: spacing.md }}>
          <GoalCard
            name="Emergency Fund (3-Month Buffer)"
            icon="shield-check"
            savedPaise={2_000_000}
            targetPaise={4_500_000}
            status="on_track"
            onPress={() => router.push('/goal/emergency-fund')}
          />
          <EmptyState
            title="More goals coming in Milestone 5"
            description="You will be able to add goals, set deadlines, and auto-split your Savings bucket."
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
});

