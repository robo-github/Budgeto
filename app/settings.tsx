import * as Haptics from 'expo-haptics';
import { Href, useRouter } from 'expo-router';
import {
  Bell,
  ChevronRight,
  Cloud,
  Database,
  Palette,
  PieChart,
  Repeat,
  ShieldCheck,
  User,
} from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, LuxuryCanvas } from '@/components';
import { formatCurrency } from '@/lib/formatters';
import { useAuthStore, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

import type { SettingsSectionId } from './setting/[section]';

interface SettingsMenuItem {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  tintColor: string;
  onPress: () => void;
}

export default function SettingsMenuScreen() {
  const router = useRouter();
  const { colors, typography, spacing, radii } = useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const incomeStreams = useFinanceStore((s) => s.incomeStreams);
  const loans = useFinanceStore((s) => s.loans);
  const cloudUser = useAuthStore((s) => s.user);
  const cloudToken = useAuthStore((s) => s.token);
  const lastSyncedAt = useAuthStore((s) => s.lastSyncedAt);

  const openSection = (section: SettingsSectionId) => {
    void Haptics.selectionAsync();
    router.push(`/setting/${section}` as Href);
  };

  const activeNotifCount = [
    settings.notifications.billReminder,
    settings.notifications.dailyReminder,
    settings.notifications.weeklySummary,
  ].filter(Boolean).length;

  const accountItems: SettingsMenuItem[] = [
    {
      id: 'cloud-auth',
      title: 'Budgeto Cloud & Google Sync',
      subtitle:
        cloudToken && cloudUser
          ? `Signed in as ${cloudUser.name}${
              lastSyncedAt ? ` • Synced ${lastSyncedAt.slice(0, 10)}` : ''
            }`
          : 'Sign in with Google or Email to sync snapshots',
      icon: <Cloud size={18} color={colors.periwinkle} />,
      tintColor: colors.primarySoft,
      onPress: () => {
        void Haptics.selectionAsync();
        router.push('/account');
      },
    },
  ];

  const moneyItems: SettingsMenuItem[] = [
    {
      id: 'profile',
      title: 'Profile & Income',
      subtitle: `${settings.userName || 'Anand'} • ${formatCurrency(
        settings.defaultMonthlyIncomePaise
      )}/mo`,
      icon: <User size={18} color={colors.primary} />,
      tintColor: colors.primarySoft,
      onPress: () => openSection('profile'),
    },
    {
      id: 'budget-split',
      title: 'Budget Split Ratio',
      subtitle: `${settings.splitRatio.needs}% Needs • ${settings.splitRatio.wants}% Wants • ${settings.splitRatio.savings}% Savings`,
      icon: <PieChart size={18} color={colors.savings} />,
      tintColor: colors.successSoft,
      onPress: () => openSection('budget-split'),
    },
    {
      id: 'income-loans',
      title: 'Income & Loans',
      subtitle: `${incomeStreams.length} stream${
        incomeStreams.length === 1 ? '' : 's'
      } • ${loans.length} loan${loans.length === 1 ? '' : 's'}`,
      icon: <Repeat size={18} color={colors.emis} />,
      tintColor: colors.warningSoft,
      onPress: () => openSection('income-loans'),
    },
  ];

  const preferencesItems: SettingsMenuItem[] = [
    {
      id: 'notifications',
      title: 'Notifications & Reminders',
      subtitle:
        activeNotifCount > 0
          ? `${activeNotifCount} local reminder${
              activeNotifCount === 1 ? '' : 's'
            } enabled`
          : 'All reminders paused',
      icon: <Bell size={18} color={colors.warning} />,
      tintColor: colors.warningSoft,
      onPress: () => openSection('notifications'),
    },
    {
      id: 'privacy',
      title: 'Privacy & Security',
      subtitle: settings.biometricLockEnabled
        ? 'App Lock enabled (Biometrics / PIN)'
        : 'Offline SQLite storage • App Lock off',
      icon: <ShieldCheck size={18} color={colors.success} />,
      tintColor: colors.successSoft,
      onPress: () => openSection('privacy'),
    },
    {
      id: 'appearance',
      title: 'Appearance',
      subtitle: `${
        settings.themeMode.charAt(0).toUpperCase() + settings.themeMode.slice(1)
      } theme • ₹ INR`,
      icon: <Palette size={18} color={colors.wants} />,
      tintColor: colors.primarySoft,
      onPress: () => openSection('appearance'),
    },
  ];

  const dataItems: SettingsMenuItem[] = [
    {
      id: 'backup',
      title: 'Backup, Demo & Reset',
      subtitle: settings.demoDataEnabled
        ? 'Demo mode active • Export JSON or reset device data'
        : 'Export JSON backup, restore file, or reset local data',
      icon: <Database size={18} color={colors.danger} />,
      tintColor: colors.dangerSoft,
      onPress: () => openSection('backup'),
    },
  ];

  const renderGroup = (heading: string, items: SettingsMenuItem[]) => (
    <View style={{ gap: spacing.xs }}>
      <Text
        style={[
          typography.caption,
          {
            color: colors.muted,
            letterSpacing: 0.7,
            textTransform: 'uppercase',
            marginLeft: spacing.xs,
          },
        ]}
      >
        {heading}
      </Text>
      <Card glass padded={false} style={{ overflow: 'hidden' }}>
        {items.map((item, idx) => (
          <Pressable
            key={item.id}
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityLabel={item.title}
            style={({ pressed }) => [
              styles.row,
              {
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                borderTopColor: colors.border,
                backgroundColor: pressed
                  ? colors.surfaceElevated
                  : 'transparent',
                borderRadius: idx === 0 || idx === items.length - 1 ? radii.card : 0,
              },
            ]}
          >
            <View
              style={[
                styles.iconBox,
                { backgroundColor: item.tintColor },
              ]}
            >
              {item.icon}
            </View>
            <View style={{ flex: 1, marginLeft: spacing.md, marginRight: spacing.sm }}>
              <Text style={[typography.bodySemibold, { color: colors.text }]}>
                {item.title}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 2 },
                ]}
              >
                {item.subtitle}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </Pressable>
        ))}
      </Card>
    </View>
  );

  return (
    <LuxuryCanvas>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{
          padding: spacing.xl,
          gap: spacing.lg,
          paddingBottom: spacing.xxxl,
        }}
      >
        {renderGroup('Account', accountItems)}
        {renderGroup('Money & Planning', moneyItems)}
        {renderGroup('Preferences', preferencesItems)}
        {renderGroup('Data & Storage', dataItems)}
      </ScrollView>
    </LuxuryCanvas>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
