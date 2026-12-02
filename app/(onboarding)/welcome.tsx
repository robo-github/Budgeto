import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ShieldCheck, Sparkles } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgGrad, Path, Rect, Stop } from 'react-native-svg';

import { Button } from '@/components';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function OnboardingWelcomeScreen() {
  const router = useRouter();
  const { colors, typography, spacing } = useAppTheme();
  const toggleDemoData = useFinanceStore((s) => s.toggleDemoData);
  const isBusy = useFinanceStore((s) => s.isBusy);

  const handleLoadDemo = async () => {
    await toggleDemoData(true);
    router.replace('/(tabs)');
  };

  return (
    <LinearGradient
      colors={[
        colors.heroDeepStart,
        colors.heroCobaltMid,
        colors.primary,
        colors.primaryGradientEnd,
      ]}
      locations={[0, 0.4, 0.78, 1]}
      start={{ x: 0.2, y: 0 }}
      end={{ x: 0.85, y: 1 }}
      style={styles.gradientBg}
    >
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.xl,
            paddingBottom: spacing.xl,
            justifyContent: 'space-between',
          }}
          showsVerticalScrollIndicator={false}
        >
          {/* Editorial Display Headline */}
          <View>
            <View style={styles.brandBadge}>
              <Sparkles size={14} color={colors.periwinkle} />
              <Text
                style={[
                  typography.caption,
                  { color: colors.periwinkle, marginLeft: 6, letterSpacing: 1 },
                ]}
              >
                BUDGETO • INR ₹
              </Text>
            </View>

            <Text
              style={[
                typography.display,
                styles.heroTitle,
                { color: colors.white, marginTop: spacing.lg },
              ]}
            >
              Modern Tools{'\n'}for Modern{'\n'}
              <Text style={{ color: colors.lavender }}>Rupee Finance</Text>
            </Text>

            <Text
              style={[
                typography.body,
                {
                  color: 'rgba(255,255,255,0.78)',
                  marginTop: spacing.md,
                  fontSize: 15,
                  lineHeight: 22,
                },
              ]}
            >
              Split every rupee into EMIs, Needs, Wants, and Savings goals
              automatically — 100% private & offline.
            </Text>
          </View>

          {/* Sleek Floating Obsidian & Glass Card Artwork */}
          <View style={styles.cardStage}>
            <View style={styles.backGlassCard} />
            <LinearGradient
              colors={['#0A0B18', '#141736', '#060611']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.obsidianCard}
            >
              <View style={styles.cardTopRow}>
                <Svg width={38} height={28} viewBox="0 0 38 28">
                  <Defs>
                    <SvgGrad id="chip" x1="0" y1="0" x2="1" y2="1">
                      <Stop offset="0%" stopColor="#97B2FF" />
                      <Stop offset="100%" stopColor="#BAAEFF" />
                    </SvgGrad>
                  </Defs>
                  <Rect
                    x={1}
                    y={1}
                    width={36}
                    height={26}
                    rx={6}
                    fill="url(#chip)"
                    fillOpacity={0.28}
                    stroke="#97B2FF"
                    strokeWidth={1.2}
                  />
                  <Path
                    d="M12 1V27M26 1V27M1 14H37"
                    stroke="#97B2FF"
                    strokeOpacity={0.55}
                    strokeWidth={1}
                  />
                </Svg>
                <View style={styles.offlinePill}>
                  <ShieldCheck size={12} color={colors.periwinkle} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.periwinkle, marginLeft: 4, fontSize: 11 },
                    ]}
                  >
                    OFFLINE VAULT
                  </Text>
                </View>
              </View>

              <View style={{ marginTop: spacing.xl }}>
                <Text
                  style={[
                    typography.caption,
                    { color: 'rgba(255,255,255,0.6)' },
                  ]}
                >
                  SMART SPLIT ENGINE
                </Text>
                <Text
                  style={[
                    typography.title,
                    { color: colors.white, marginTop: 4 },
                  ]}
                >
                  ₹15,000<Text style={{ opacity: 0.45 }}>.00</Text>
                </Text>
              </View>

              <View style={styles.cardBottomRow}>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.lavender },
                  ]}
                >
                  50% Needs • 30% Wants • 20% Goals
                </Text>
              </View>
            </LinearGradient>
          </View>

          {/* Signature Pill CTA + Circular Arrow */}
          <View style={{ gap: spacing.md }}>
            <Button
              label="Get Started"
              variant="white"
              withArrowCircle
              fullWidth
              onPress={() => router.push('/(onboarding)/income')}
            />
            <Pressable
              onPress={() => void handleLoadDemo()}
              disabled={isBusy}
              accessibilityRole="button"
              accessibilityLabel="Explore with 15,000 rupee sample data"
              style={styles.demoLink}
            >
              <Text
                style={[
                  typography.bodyMedium,
                  { color: 'rgba(255,255,255,0.88)' },
                ]}
              >
                {isBusy ? 'Loading demo...' : 'Explore with ₹15,000 sample data'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/account')}
              accessibilityRole="button"
              accessibilityLabel="Sign in with Google or Budgeto Cloud"
              style={styles.demoLink}
            >
              <Text
                style={[
                  typography.caption,
                  { color: colors.periwinkle },
                ]}
              >
                Already on Budgeto Cloud? Sign in with Google
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradientBg: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  heroTitle: {
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.2,
  },
  cardStage: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 24,
  },
  backGlassCard: {
    position: 'absolute',
    width: '86%',
    height: 176,
    top: -14,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  obsidianCard: {
    width: '100%',
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(151,178,255,0.3)',
    shadowColor: '#060611',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.45,
    shadowRadius: 26,
    elevation: 12,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  offlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56,59,255,0.25)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  cardBottomRow: {
    marginTop: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  demoLink: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
});
