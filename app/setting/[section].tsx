import * as LocalAuthentication from 'expo-local-authentication';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { BellRing } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  Button,
  Card,
  Chip,
  ConfirmDialog,
  LuxuryCanvas,
  SegmentedControl,
  Slider,
  Snackbar,
  ToggleRow,
} from '@/components';
import { ManageStreamsSheet } from '@/features/income';
import { rebalanceCustomRatio } from '@/lib/calculations';
import { BUDGET_PRESETS } from '@/lib/constants';
import {
  exportJsonBackup,
  pickAndValidateJsonBackup,
} from '@/lib/export/backup';
import {
  formatDisplayDate,
  formatIndianIntegerString,
  paiseToRupees,
  parseRupeeInputToPaise,
} from '@/lib/formatters';
import {
  buildScheduledReminderPlan,
  requestNotificationPermissions,
  sendTestNotification,
  syncRollingNotifications,
} from '@/lib/notifications';
import { getLocalFinanceRepository } from '@/repositories';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';
import {
  IncomeType,
  NotificationSettings,
  SplitRatio,
  ThemeMode,
} from '@/types';

export type SettingsSectionId =
  | 'profile'
  | 'budget-split'
  | 'income-loans'
  | 'notifications'
  | 'privacy'
  | 'appearance'
  | 'backup';

const SECTION_TITLES: Record<SettingsSectionId, string> = {
  profile: 'Profile & Income',
  'budget-split': 'Budget Split Ratio',
  'income-loans': 'Income & Loans',
  notifications: 'Notifications & Reminders',
  privacy: 'Privacy & Security',
  appearance: 'Appearance',
  backup: 'Backup, Demo & Reset',
};

export default function SettingSectionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ section?: string }>();
  const rawSection = Array.isArray(params.section)
    ? params.section[0]
    : params.section;
  const section: SettingsSectionId =
    rawSection && rawSection in SECTION_TITLES
      ? (rawSection as SettingsSectionId)
      : 'profile';

  const { colors, typography, tabularNums, spacing, radii } = useAppTheme();

  const settings = useFinanceStore((s) => s.settings);
  const incomeStreams = useFinanceStore((s) => s.incomeStreams);
  const loans = useFinanceStore((s) => s.loans);
  const holdings = useFinanceStore((s) => s.holdings);
  const recurringExpenses = useFinanceStore((s) => s.recurringExpenses);
  const updateSettings = useFinanceStore((s) => s.updateSettings);
  const toggleDemoData = useFinanceStore((s) => s.toggleDemoData);
  const importSnapshotData = useFinanceStore((s) => s.importSnapshotData);
  const resetOnboardingDraftFromSettings = useFinanceStore(
    (s) => s.resetOnboardingDraftFromSettings
  );
  const resetAllData = useFinanceStore((s) => s.resetAllData);
  const isBusy = useFinanceStore((s) => s.isBusy);

  const [nameInput, setNameInput] = useState(settings.userName);
  const [incomeInput, setIncomeInput] = useState(() =>
    String(Math.round(paiseToRupees(settings.defaultMonthlyIncomePaise)))
  );
  const [ratioDraft, setRatioDraft] = useState<SplitRatio>(settings.splitRatio);
  const [streamsSheetOpen, setStreamsSheetOpen] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [resetStep, setResetStep] = useState<0 | 1 | 2>(0);
  const [toast, setToast] = useState<string | null>(null);

  const formattedIncome = useMemo(() => {
    if (!incomeInput) return '';
    const [whole = '0', dec] = incomeInput.split('.');
    const grouped = formatIndianIntegerString(whole || '0');
    return incomeInput.includes('.') ? `${grouped}.${dec ?? ''}` : grouped;
  }, [incomeInput]);

  const ratioChanged =
    ratioDraft.needs !== settings.splitRatio.needs ||
    ratioDraft.wants !== settings.splitRatio.wants ||
    ratioDraft.savings !== settings.splitRatio.savings;

  const handleSaveProfileAndIncome = async () => {
    const parsedIncome = parseRupeeInputToPaise(incomeInput);
    if (parsedIncome === null) {
      setToast('Please enter a valid positive income');
      return;
    }
    await updateSettings({
      userName: nameInput.trim(),
      defaultMonthlyIncomePaise: parsedIncome,
    });
    setToast('Profile and default income updated');
  };

  const handleSaveRatio = async () => {
    await updateSettings({ splitRatio: ratioDraft });
    setToast('Budget ratio updated for future income entries');
  };

  const handleThemeChange = async (mode: ThemeMode) => {
    await updateSettings({ themeMode: mode });
    setToast(`Theme set to ${mode}`);
  };

  const handleIncomeTypeChange = async (incomeType: IncomeType) => {
    await updateSettings({ incomeType });
    setToast('Income type updated');
  };

  const handleDemoToggle = async (enabled: boolean) => {
    await toggleDemoData(enabled);
    const updated = useFinanceStore.getState().settings;
    setNameInput(updated.userName);
    setIncomeInput(
      String(Math.round(paiseToRupees(updated.defaultMonthlyIncomePaise)))
    );
    setRatioDraft(updated.splitRatio);
    setToast(
      enabled
        ? 'Loaded ₹15,000 sample demo data'
        : 'Cleared sample demo data'
    );
  };

  const handleReplayOnboarding = () => {
    resetOnboardingDraftFromSettings();
    router.push('/(onboarding)/income');
  };

  const handleFinalReset = async () => {
    setResetStep(0);
    await resetAllData();
    router.replace('/(onboarding)/welcome');
  };

  const handleToggleNotification = async (
    key: keyof NotificationSettings,
    nextVal: boolean
  ) => {
    if (nextVal && Platform.OS !== 'web') {
      const granted = await requestNotificationPermissions();
      if (!granted) {
        setToast('Enable notification permissions in system settings');
        return;
      }
    }
    const nextNotifs: NotificationSettings = {
      ...settings.notifications,
      [key]: nextVal,
    };
    await updateSettings({ notifications: nextNotifs });
    const count = await syncRollingNotifications({
      settings: { ...settings, notifications: nextNotifs },
      loans,
      incomeStreams,
      holdings,
      recurringExpenses,
      requestPermissionIfNeeded: nextVal,
    });
    setToast(
      nextVal
        ? count > 0
          ? `Reminder enabled (${count} scheduled)`
          : 'Reminder preference saved'
        : 'Reminder disabled'
    );
  };

  const handleTestNotification = async () => {
    // Sync scheduled reminders first so cancelAllScheduledNotificationsAsync never clears the test alert
    const count = await syncRollingNotifications({
      settings,
      loans,
      incomeStreams,
      holdings,
      recurringExpenses,
      requestPermissionIfNeeded: true,
    });
    const result = await sendTestNotification();
    if (!result.ok) {
      setToast(
        result.reason === 'permission_denied'
          ? 'Enable notification permissions in system settings for Budgeto'
          : result.reason === 'web_unsupported'
            ? 'Local notifications fire on Android and iOS builds'
            : result.errorMessage || 'Could not trigger test notification'
      );
      return;
    }
    setToast(
      count > 0
        ? `Test notification sent! ${count} upcoming alerts scheduled`
        : 'Test notification sent! Check your notification tray'
    );
  };

  const upcomingAlerts = useMemo(
    () =>
      buildScheduledReminderPlan({
        settings,
        loans,
        incomeStreams,
        holdings,
        recurringExpenses,
        maxCount: 8,
      }),
    [settings, loans, incomeStreams, holdings, recurringExpenses]
  );

  const handleToggleBiometric = async (enabled: boolean) => {
    if (Platform.OS === 'web') {
      await updateSettings({ biometricLockEnabled: enabled });
      setToast('Biometric lock preference saved (applies on mobile devices)');
      return;
    }
    if (enabled) {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !enrolled) {
        setToast('No FaceID, Fingerprint, or device PIN enrolled on this device');
        return;
      }
      const verify = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Verify identity to enable App Lock',
        disableDeviceFallback: false,
      });
      if (!verify.success) {
        setToast('Verification cancelled');
        return;
      }
    }
    await updateSettings({ biometricLockEnabled: enabled });
    setToast(enabled ? 'Biometric app lock enabled' : 'App lock disabled');
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    try {
      const repo = await getLocalFinanceRepository();
      const snapshot = await repo.loadSnapshot();
      const ok = await exportJsonBackup(snapshot);
      setToast(ok ? 'JSON backup exported' : 'Backup prepared');
    } catch {
      setToast('Could not export JSON backup');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackup = async () => {
    setBackupBusy(true);
    try {
      const picked = await pickAndValidateJsonBackup();
      if ('canceled' in picked) {
        return;
      }
      if (!picked.ok) {
        setToast(picked.error);
        return;
      }
      await importSnapshotData(picked.snapshot);
      const updated = useFinanceStore.getState().settings;
      setNameInput(updated.userName);
      setIncomeInput(
        String(Math.round(paiseToRupees(updated.defaultMonthlyIncomePaise)))
      );
      setRatioDraft(updated.splitRatio);
      setToast('Backup restored successfully');
    } catch {
      setToast('Failed to restore backup file');
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <LuxuryCanvas>
      <Stack.Screen options={{ title: SECTION_TITLES[section] }} />

      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 24}
        style={{ flex: 1 }}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={{
            padding: spacing.xl,
            gap: spacing.lg,
            paddingBottom: spacing.xxxl,
          }}
          keyboardShouldPersistTaps="handled"
        >
        {section === 'profile' ? (
          <Card glass>
            <Text style={[typography.heading, { color: colors.text }]}>
              Profile & Default Income
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: 2, marginBottom: spacing.md },
              ]}
            >
              Changes apply to future income entries only
            </Text>

            <Text style={[typography.caption, { color: colors.muted }]}>NAME</Text>
            <TextInput
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Your name"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Your name"
              style={[
                typography.body,
                styles.input,
                {
                  color: colors.text,
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.chip,
                  marginTop: spacing.xs,
                  marginBottom: spacing.md,
                  paddingHorizontal: spacing.md,
                },
              ]}
            />

            <Text style={[typography.caption, { color: colors.muted }]}>
              DEFAULT MONTHLY INCOME (₹)
            </Text>
            <View
              style={[
                styles.incomeRow,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.chip,
                  marginTop: spacing.xs,
                  marginBottom: spacing.md,
                  paddingHorizontal: spacing.md,
                },
              ]}
            >
              <Text style={[typography.bodySemibold, { color: colors.primary }]}>
                ₹
              </Text>
              <TextInput
                value={formattedIncome}
                onChangeText={(t) => {
                  const cleaned = t.replace(/[^0-9.]/g, '');
                  const parts = cleaned.split('.');
                  const whole = (parts[0] ?? '').slice(0, 9);
                  setIncomeInput(
                    parts.length > 1
                      ? `${whole}.${(parts[1] ?? '').slice(0, 2)}`
                      : whole
                  );
                }}
                keyboardType="decimal-pad"
                placeholder="15,000"
                placeholderTextColor={colors.muted}
                accessibilityLabel="Default monthly income"
                style={[
                  typography.bodySemibold,
                  tabularNums,
                  styles.incomeField,
                  { color: colors.text },
                ]}
              />
            </View>

            <SegmentedControl<IncomeType>
              value={settings.incomeType}
              onChange={handleIncomeTypeChange}
              options={[
                { label: 'Fixed salary', value: 'fixed' },
                { label: 'Irregular', value: 'irregular' },
              ]}
            />

            <View style={{ marginTop: spacing.md }}>
              <Button
                label="Save profile & income"
                variant="secondary"
                fullWidth
                onPress={handleSaveProfileAndIncome}
              />
            </View>
          </Card>
        ) : null}

        {section === 'budget-split' ? (
          <Card glass>
            <Text style={[typography.heading, { color: colors.text }]}>
              Smart Budget Split
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: 2, marginBottom: spacing.md },
              ]}
            >
              Applies to new income deposits — past entries keep their snapshot
            </Text>

            <View style={styles.presetChips}>
              {BUDGET_PRESETS.map((preset) => {
                const active =
                  ratioDraft.needs === preset.ratio.needs &&
                  ratioDraft.wants === preset.ratio.wants &&
                  ratioDraft.savings === preset.ratio.savings;
                return (
                  <Chip
                    key={preset.id}
                    label={preset.label}
                    selected={active}
                    onPress={() => setRatioDraft(preset.ratio)}
                  />
                );
              })}
            </View>

            <View style={{ marginTop: spacing.lg }}>
              <Slider
                label="Needs"
                value={ratioDraft.needs}
                color={colors.needs}
                onChange={(val) =>
                  setRatioDraft((prev) => rebalanceCustomRatio(prev, 'needs', val))
                }
              />
              <Slider
                label="Wants"
                value={ratioDraft.wants}
                color={colors.wants}
                onChange={(val) =>
                  setRatioDraft((prev) => rebalanceCustomRatio(prev, 'wants', val))
                }
              />
              <Slider
                label="Savings & Investing"
                value={ratioDraft.savings}
                color={colors.savings}
                onChange={(val) =>
                  setRatioDraft((prev) => rebalanceCustomRatio(prev, 'savings', val))
                }
              />
            </View>

            {ratioChanged ? (
              <Button
                label="Save new split ratio"
                fullWidth
                onPress={handleSaveRatio}
              />
            ) : null}
          </Card>
        ) : null}

        {section === 'income-loans' ? (
          <Card glass>
            <Text style={[typography.heading, { color: colors.text }]}>
              Income Streams & Loans
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: 2, marginBottom: spacing.md },
              ]}
            >
              Manage recurring salary/freelance streams and EMI schedules
            </Text>
            <View style={{ gap: spacing.sm }}>
              <Button
                label={`Manage Income Streams (${incomeStreams.length})`}
                variant="secondary"
                fullWidth
                onPress={() => setStreamsSheetOpen(true)}
              />
              <Button
                label={`Manage Loans & EMIs (${loans.length})`}
                variant="secondary"
                fullWidth
                onPress={() => router.push('/loans')}
              />
            </View>
          </Card>
        ) : null}

        {section === 'notifications' ? (
          <>
            <Card glass>
              <Text style={[typography.heading, { color: colors.text }]}>
                Notifications & Reminders
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 2, marginBottom: spacing.sm },
                ]}
              >
                Local on-device reminders (3 days before, 1 day before, and on due day)
              </Text>
              <ToggleRow
                title="EMI, Bill & SIP Due Reminders"
                subtitle="Alerts 3 days before, 1 day before, and on due day for EMIs, bills, salary & SIP plans"
                value={settings.notifications.billReminder}
                onValueChange={(v) => void handleToggleNotification('billReminder', v)}
              />
              <ToggleRow
                title="Daily Expense Check-in (8:30 PM)"
                subtitle="Quick evening nudge to log today's spending"
                value={settings.notifications.dailyReminder}
                onValueChange={(v) => void handleToggleNotification('dailyReminder', v)}
              />
              <ToggleRow
                title="Weekly Money Summary (Sunday)"
                subtitle="Weekly review prompt for bucket headroom and goals"
                value={settings.notifications.weeklySummary}
                onValueChange={(v) => void handleToggleNotification('weeklySummary', v)}
              />

              <View style={{ marginTop: spacing.md }}>
                <Button
                  label="Send Test Notification"
                  leftIcon={<BellRing size={16} color={colors.white} />}
                  fullWidth
                  onPress={() => void handleTestNotification()}
                />
              </View>
            </Card>

            <Card glass>
              <Text style={[typography.heading, { color: colors.text }]}>
                Upcoming Scheduled Alerts ({upcomingAlerts.length})
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 2, marginBottom: spacing.md },
                ]}
              >
                Automatically refreshed whenever loans, SIPs, or bills change
              </Text>
              {upcomingAlerts.length > 0 ? (
                <View style={{ gap: spacing.sm }}>
                  {upcomingAlerts.map((alert) => {
                    const hh = String(alert.triggerDate.getHours()).padStart(2, '0');
                    const mm = String(alert.triggerDate.getMinutes()).padStart(2, '0');
                    const iso = `${alert.triggerDate.getFullYear()}-${String(
                      alert.triggerDate.getMonth() + 1
                    ).padStart(2, '0')}-${String(alert.triggerDate.getDate()).padStart(2, '0')}`;
                    return (
                      <View
                        key={alert.id}
                        style={{
                          paddingVertical: spacing.sm,
                          paddingHorizontal: spacing.md,
                          borderRadius: radii.chip,
                          backgroundColor: colors.surfaceElevated,
                        }}
                      >
                        <Text style={[typography.bodySemibold, { color: colors.text }]}>
                          {alert.title}
                        </Text>
                        <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
                          {formatDisplayDate(iso)} at {hh}:{mm} • {alert.body}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Turn on at least one reminder toggle above to preview scheduled alerts.
                </Text>
              )}
            </Card>
          </>
        ) : null}

        {section === 'privacy' ? (
          <>
            <Card glass>
              <Text style={[typography.heading, { color: colors.text }]}>
                App Lock & Authentication
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 2, marginBottom: spacing.sm },
                ]}
              >
                Protect your financial balances when opening Budgeto
              </Text>
              <ToggleRow
                title="App Lock (Biometrics / PIN)"
                subtitle="Require FaceID, fingerprint, or passcode when opening Budgeto"
                value={settings.biometricLockEnabled}
                onValueChange={(v) => void handleToggleBiometric(v)}
              />
            </Card>

            <Card glass>
              <Text style={[typography.heading, { color: colors.text }]}>
                How Your Data Is Stored
              </Text>
              <Text
                style={[
                  typography.body,
                  { color: colors.muted, marginTop: spacing.xs, lineHeight: 20 },
                ]}
              >
                All transactions, budgets, loans, and goals are saved locally on
                your device in SQLite. Cloud backups to MongoDB Atlas only happen
                when you sign in under Budgeto Cloud & Auth.
              </Text>
            </Card>
          </>
        ) : null}

        {section === 'appearance' ? (
          <Card glass>
            <Text style={[typography.heading, { color: colors.text }]}>
              Appearance & Currency
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: 2, marginBottom: spacing.md },
              ]}
            >
              Currency: Indian Rupee (₹ INR)
            </Text>
            <SegmentedControl<ThemeMode>
              value={settings.themeMode}
              onChange={handleThemeChange}
              options={[
                { label: 'System', value: 'system' },
                { label: 'Light', value: 'light' },
                { label: 'Dark', value: 'dark' },
              ]}
            />
          </Card>
        ) : null}

        {section === 'backup' ? (
          <>
            <Card glass>
              <Text style={[typography.heading, { color: colors.text }]}>
                Backup & Restore
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 2, marginBottom: spacing.md },
                ]}
              >
                Export your full offline database as JSON or restore from a saved file
              </Text>
              <View style={{ gap: spacing.sm }}>
                <Button
                  label="Export JSON Backup"
                  variant="secondary"
                  loading={backupBusy}
                  fullWidth
                  onPress={() => void handleExportBackup()}
                />
                <Button
                  label="Restore from JSON Backup"
                  variant="secondary"
                  loading={backupBusy}
                  fullWidth
                  onPress={() => void handleRestoreBackup()}
                />
              </View>
            </Card>

            <Card glass>
              <Text style={[typography.heading, { color: colors.text }]}>
                Sample Data & Setup
              </Text>
              <View style={{ marginTop: spacing.sm }}>
                <ToggleRow
                  title="Demo mode (₹15,000 sample data)"
                  subtitle="Fill Budgeto with a sample month of income, expenses, and goals"
                  value={settings.demoDataEnabled}
                  disabled={isBusy}
                  onValueChange={handleDemoToggle}
                />
              </View>
              <View style={{ marginTop: spacing.md }}>
                <Button
                  label="Re-run onboarding wizard"
                  variant="secondary"
                  fullWidth
                  onPress={handleReplayOnboarding}
                />
              </View>
            </Card>

            <Card glass>
              <Text style={[typography.heading, { color: colors.danger }]}>
                Reset Data
              </Text>
              <Text
                style={[
                  typography.body,
                  { color: colors.muted, marginTop: spacing.xs, marginBottom: spacing.md },
                ]}
              >
                Permanently clear all income entries, expenses, goals, and
                settings on this device.
              </Text>
              <Button
                label="Reset all data"
                variant="danger"
                fullWidth
                onPress={() => setResetStep(1)}
              />
            </Card>
          </>
        ) : null}

        <ConfirmDialog
          visible={resetStep === 1}
          title="Reset all data?"
          message="This will erase all your local Budgeto transactions, buckets, and goals."
          confirmLabel="Continue"
          destructive
          onCancel={() => setResetStep(0)}
          onConfirm={() => setResetStep(2)}
        />

        <ConfirmDialog
          visible={resetStep === 2}
          title="Are you completely sure?"
          message="This action cannot be undone. Everything stored offline on this device will be wiped."
          confirmLabel="Yes, wipe everything"
          destructive
          onCancel={() => setResetStep(0)}
          onConfirm={handleFinalReset}
        />

        <ManageStreamsSheet
          visible={streamsSheetOpen}
          onClose={() => setStreamsSheetOpen(false)}
          onAdded={(name) => setToast(`Added stream: ${name}`)}
        />
        </ScrollView>
      </KeyboardAvoidingView>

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
  container: {
    flex: 1,
  },
  input: {
    height: 46,
  },
  incomeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
  },
  incomeField: {
    flex: 1,
    paddingLeft: 8,
  },
  presetChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
});
