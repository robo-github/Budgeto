import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ShieldCheck, Sparkles, Target } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AmountText,
  Card,
  EmptyState,
  GlassSurface,
  GoalCard,
  LuxuryCanvas,
} from '@/components';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function GoalsScreen() {
  const router = useRouter();
  const { colors, typography, spacing } = useAppTheme();

  const goals = useFinanceStore((s) => s.goals);

  const summary = useMemo(() => {
    if (goals.length === 0) {
      return {
        savedPaise: 2_000_000,
        targetPaise: 4_500_000,
        activeCount: 1,
        completedCount: 0,
      };
    }
    return {
      savedPaise: goals.reduce((sum, g) => sum + g.savedPaise, 0),
      targetPaise: goals.reduce((sum, g) => sum + g.targetPaise, 0),
      activeCount: goals.filter((g) => !g.isCompleted).length,
      completedCount: goals.filter((g) => g.isCompleted).length,
    };
  }, [goals]);

  const progressPct =
    summary.targetPaise > 0
      ? Math.min(100, Math.round((summary.savedPaise / summary.targetPaise) * 100))
      : 0;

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
                    Goals
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.periwinkle, marginTop: 2 },
                    ]}
                  >
                    Priority buckets & inflation-aware targets
                  </Text>
                </View>

                <GlassSurface
                  tone="hero"
                  borderRadius={999}
                  contentStyle={styles.heroChipInner}
                >
                  <Target size={14} color={colors.periwinkle} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.white, marginLeft: 6 },
                    ]}
                  >
                    {progressPct}% funded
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
                  Total saved across goals
                </Text>
                <AmountText
                  amountPaise={summary.savedPaise}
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
                    TOTAL TARGET
                  </Text>
                  <AmountText
                    amountPaise={summary.targetPaise}
                    variant="heading"
                    color={colors.white}
                    compact
                    style={{ marginTop: 2 }}
                  />
                </View>
                <View style={[styles.heroStatCol, { alignItems: 'center' }]}>
                  <Text
                    style={[
                      typography.caption,
                      { color: 'rgba(255,255,255,0.7)' },
                    ]}
                  >
                    ACTIVE
                  </Text>
                  <Text
                    style={[
                      typography.heading,
                      { color: colors.white, marginTop: 2 },
                    ]}
                  >
                    {summary.activeCount}
                  </Text>
                </View>
                <View style={[styles.heroStatCol, { alignItems: 'flex-end' }]}>
                  <Text
                    style={[
                      typography.caption,
                      { color: 'rgba(255,255,255,0.7)' },
                    ]}
                  >
                    ACHIEVED
                  </Text>
                  <Text
                    style={[
                      typography.heading,
                      { color: colors.periwinkle, marginTop: 2 },
                    ]}
                  >
                    {summary.completedCount}
                  </Text>
                </View>
              </GlassSurface>
            </View>
          </SafeAreaView>
        </LinearGradient>

        <View
          style={{
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.xl,
            gap: spacing.md,
          }}
        >
          {goals.length > 0 ? (
            goals.map((goal) => (
              <GoalCard
                key={goal.id}
                name={goal.name}
                icon={goal.icon}
                savedPaise={goal.savedPaise}
                targetPaise={goal.targetPaise}
                status={
                  goal.isCompleted
                    ? 'completed'
                    : goal.savedPaise >= goal.targetPaise * 0.5
                    ? 'on_track'
                    : 'behind'
                }
                onPress={() => router.push(`/goal/${goal.id}`)}
              />
            ))
          ) : (
            <GoalCard
              name="Emergency Fund (3-Month Buffer)"
              icon="shield-check"
              savedPaise={2_000_000}
              targetPaise={4_500_000}
              status="on_track"
              onPress={() => router.push('/goal/emergency-fund')}
            />
          )}

          <Card glass>
            <View style={styles.featureRow}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.primarySoft },
                ]}
              >
                <ShieldCheck size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Text style={[typography.bodySemibold, { color: colors.text }]}>
                  3-Month Emergency Rule
                </Text>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.muted, marginTop: 2 },
                  ]}
                >
                  Needs + EMIs × 3 months are prioritized automatically before
                  discretionary investing.
                </Text>
              </View>
            </View>
          </Card>

          <Card glass>
            <View style={styles.featureRow}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.emisSoft },
                ]}
              >
                <Sparkles size={18} color={colors.emis} />
              </View>
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Text style={[typography.bodySemibold, { color: colors.text }]}>
                  Inflation-Adjusted Goals (M6)
                </Text>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.muted, marginTop: 2 },
                  ]}
                >
                  Custom goals, India CPI inflation projection, and auto-split
                  priority rules arrive next in Milestone 6.
                </Text>
              </View>
            </View>
          </Card>

          {goals.length === 0 ? (
            <Card glass>
              <EmptyState
                title="Create your first custom goal soon"
                description="Tap the Emergency Fund card above to inspect buffer progress, or enable Demo Mode in Settings."
              />
            </Card>
          ) : null}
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
  heroChipInner: {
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
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
