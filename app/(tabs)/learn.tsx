import { LinearGradient } from 'expo-linear-gradient';
import { BookOpen, Calculator, Shield, Sparkles } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Card, Chip, GlassSurface, LuxuryCanvas } from '@/components';
import { useAppTheme } from '@/theme';

const GUIDE_CARDS = [
  {
    id: 'emergency-fund',
    badge: 'Low Risk',
    accent: 'success' as const,
    icon: Shield,
    title: '3-Month Emergency Buffer',
    body: 'Keep 3 months of essential living expenses plus EMIs in liquid savings before taking market risk.',
  },
  {
    id: 'smart-split',
    badge: 'Foundation',
    accent: 'primary' as const,
    icon: Sparkles,
    title: 'How Smart Split Protects EMIs',
    body: 'Every income inflow funds due EMIs first, then Needs and your safety buffer, then splits the rest by your chosen ratio.',
  },
  {
    id: 'sip-compounding',
    badge: 'Coming Soon',
    accent: 'emis' as const,
    icon: Calculator,
    title: 'Real SIP, XIRR & FD Calculators',
    body: 'Interactive mutual fund NAV backtesting (MFAPI), FX converter, and FD/RD/PPF calculators arrive in Milestone 8.',
  },
];

export default function LearnScreen() {
  const { colors, typography, spacing } = useAppTheme();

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
                <View style={{ flex: 1 }}>
                  <Text style={[typography.title, { color: colors.white }]}>
                    Grow your money
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.periwinkle, marginTop: 2 },
                    ]}
                  >
                    Plain-English finance guides & calculators
                  </Text>
                </View>

                <GlassSurface
                  tone="hero"
                  borderRadius={999}
                  contentStyle={styles.heroPillInner}
                >
                  <BookOpen size={14} color={colors.periwinkle} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.white, marginLeft: 6 },
                    ]}
                  >
                    Learning only
                  </Text>
                </GlassSurface>
              </View>

              <GlassSurface
                tone="hero"
                borderRadius={20}
                style={{ marginTop: spacing.lg }}
                contentStyle={styles.heroBannerInner}
              >
                <Text
                  style={[
                    typography.heading,
                    { color: colors.white },
                  ]}
                >
                  Wealth is built by calm habits
                </Text>
                <Text
                  style={[
                    typography.caption,
                    { color: 'rgba(255,255,255,0.8)', marginTop: 4 },
                  ]}
                >
                  Educational concepts only — never buy/sell advice. Always
                  verify rates with your bank or advisor.
                </Text>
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
          {GUIDE_CARDS.map((item) => {
            const Icon = item.icon;
            const iconColor = colors[item.accent];
            return (
              <Card key={item.id} glass>
                <View style={styles.cardTopRow}>
                  <View style={styles.chipRow}>
                    <Chip label={item.badge} selected accentColor={iconColor} />
                    <Chip label="Offline Guide" />
                  </View>
                  <Icon size={18} color={iconColor} />
                </View>
                <Text
                  style={[
                    typography.heading,
                    { color: colors.text, marginTop: spacing.md },
                  ]}
                >
                  {item.title}
                </Text>
                <Text
                  style={[
                    typography.body,
                    { color: colors.muted, marginTop: spacing.xs },
                  ]}
                >
                  {item.body}
                </Text>
              </Card>
            );
          })}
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
    gap: 12,
  },
  heroPillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  heroBannerInner: {
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
});
