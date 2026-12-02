import { useRouter } from 'expo-router';
import { PiggyBank, ShieldCheck, Sparkles, Wallet } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card } from '@/components';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

export default function OnboardingWelcomeScreen() {
  const router = useRouter();
  const { colors, typography, spacing, radii } = useAppTheme();
  const toggleDemoData = useFinanceStore((s) => s.toggleDemoData);
  const isBusy = useFinanceStore((s) => s.isBusy);

  const handleLoadDemo = async () => {
    await toggleDemoData(true);
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.xxl,
          paddingBottom: spacing.xl,
          justifyContent: 'space-between',
        }}
      >
        <View>
          <View
            style={[
              styles.logoBadge,
              {
                backgroundColor: colors.primarySoft,
                borderRadius: radii.card,
              },
            ]}
          >
            <Wallet size={32} color={colors.primary} />
          </View>

          <Text
            style={[
              typography.display,
              { color: colors.text, marginTop: spacing.xl },
            ]}
          >
            Give every rupee a clear job.
          </Text>
          <Text
            style={[
              typography.body,
              { color: colors.muted, marginTop: spacing.md, fontSize: 16, lineHeight: 24 },
            ]}
          >
            Enter your income once. Budgeto splits it into Needs, Wants, and
            Savings & Goals — 100% offline on your device.
          </Text>

          <View style={{ marginTop: spacing.xxl, gap: spacing.md }}>
            <Card>
              <View style={styles.featureRow}>
                <View
                  style={[
                    styles.featureIcon,
                    { backgroundColor: colors.needsSoft, borderRadius: radii.chip },
                  ]}
                >
                  <Sparkles size={20} color={colors.needs} />
                </View>
                <View style={styles.featureText}>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    Automatic Income Splitter
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                    Every salary or freelance payout splits instantly into buckets.
                  </Text>
                </View>
              </View>
            </Card>

            <Card>
              <View style={styles.featureRow}>
                <View
                  style={[
                    styles.featureIcon,
                    { backgroundColor: colors.savingsSoft, borderRadius: radii.chip },
                  ]}
                >
                  <PiggyBank size={20} color={colors.savings} />
                </View>
                <View style={styles.featureText}>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    Smart Goal Funding
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                    Build your emergency fund first and track every goal clearly.
                  </Text>
                </View>
              </View>
            </Card>

            <Card>
              <View style={styles.featureRow}>
                <View
                  style={[
                    styles.featureIcon,
                    { backgroundColor: colors.primarySoft, borderRadius: radii.chip },
                  ]}
                >
                  <ShieldCheck size={20} color={colors.primary} />
                </View>
                <View style={styles.featureText}>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    Private & Offline
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                    Your data stays on your device in ₹ INR — no bank login needed.
                  </Text>
                </View>
              </View>
            </Card>
          </View>
        </View>

        <View style={{ marginTop: spacing.xxl, gap: spacing.sm }}>
          <Button
            label="Get started"
            fullWidth
            onPress={() => router.push('/(onboarding)/income')}
          />
          <Button
            label="Explore with ₹15,000 sample data"
            variant="ghost"
            fullWidth
            loading={isBusy}
            onPress={handleLoadDemo}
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
  logoBadge: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featureIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
    marginLeft: 14,
  },
});

