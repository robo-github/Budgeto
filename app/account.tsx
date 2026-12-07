import * as Google from 'expo-auth-session/providers/google';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  KeyRound,
  LogOut,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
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
  Skeleton,
  Snackbar,
} from '@/components';
import { API_CONFIG } from '@/lib/api';
import { formatDisplayDate } from '@/lib/formatters';
import { useAuthStore, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

WebBrowser.maybeCompleteAuthSession();

type AuthMode = 'login' | 'register';

export default function CloudAccountScreen() {
  const router = useRouter();
  const { colors, typography, spacing, radii } = useAppTheme();

  const authHydrated = useAuthStore((s) => s.authHydrated);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const apiBaseUrl = useAuthStore((s) => s.apiBaseUrl);
  const lastSyncedAt = useAuthStore((s) => s.lastSyncedAt);
  const authBusy = useAuthStore((s) => s.authBusy);
  const authError = useAuthStore((s) => s.authError);
  const signInEmail = useAuthStore((s) => s.signInEmail);
  const signUpEmail = useAuthStore((s) => s.signUpEmail);
  const signInGoogle = useAuthStore((s) => s.signInGoogle);
  const changePassword = useAuthStore((s) => s.changePassword);
  const deleteAccount = useAuthStore((s) => s.deleteAccount);
  const signOut = useAuthStore((s) => s.signOut);
  const pushLocalToCloud = useAuthStore((s) => s.pushLocalToCloud);
  const pullCloudToLocal = useAuthStore((s) => s.pullCloudToLocal);
  const clearAuthError = useAuthStore((s) => s.clearAuthError);

  const settings = useFinanceStore((s) => s.settings);
  const updateSettings = useFinanceStore((s) => s.updateSettings);
  const updateOnboardingDraft = useFinanceStore(
    (s) => s.updateOnboardingDraft
  );

  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState(settings.userName || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const hasGoogleConfig = Boolean(
    API_CONFIG.googleClientIds.web ||
      API_CONFIG.googleClientIds.android ||
      API_CONFIG.googleClientIds.ios
  );

  const [googleRequest, googleResponse, promptGoogleAsync] =
    Google.useIdTokenAuthRequest({
      webClientId:
        API_CONFIG.googleClientIds.web || 'unconfigured.apps.googleusercontent.com',
      androidClientId:
        API_CONFIG.googleClientIds.android || 'unconfigured.apps.googleusercontent.com',
      iosClientId:
        API_CONFIG.googleClientIds.ios ||
        API_CONFIG.googleClientIds.web ||
        'unconfigured.apps.googleusercontent.com',
    });

  const completeSignedInNavigation = useCallback(
    async (justRegistered: boolean) => {
      const signedUser = useAuthStore.getState().user;
      const accountName = signedUser?.name?.trim() || '';

      if (justRegistered) {
        if (accountName) {
          updateOnboardingDraft({ userName: accountName });
          await updateSettings({ userName: accountName });
        }
        if (useFinanceStore.getState().settings.onboardingCompleted) {
          await pushLocalToCloud();
          setToast('Account created & synced to MongoDB');
          router.replace('/(tabs)');
        } else {
          router.replace('/(onboarding)/income');
        }
        return;
      }

      const pullRes = await pullCloudToLocal();
      const latestSettings = useFinanceStore.getState().settings;
      if (accountName && !latestSettings.userName.trim()) {
        updateOnboardingDraft({ userName: accountName });
        await updateSettings({ userName: accountName });
      }

      if (pullRes.ok && pullRes.hadData) {
        setToast('Signed in & restored cloud snapshot');
        router.replace(
          useFinanceStore.getState().settings.onboardingCompleted
            ? '/(tabs)'
            : '/(onboarding)/income'
        );
        return;
      }

      if (latestSettings.onboardingCompleted) {
        await pushLocalToCloud();
        setToast('Signed in & backed up your local wallet');
        router.replace('/(tabs)');
      } else {
        if (accountName) {
          updateOnboardingDraft({ userName: accountName });
        }
        router.replace('/(onboarding)/income');
      }
    },
    [pullCloudToLocal, pushLocalToCloud, router, updateOnboardingDraft, updateSettings]
  );

  // Pre-warm Render backend silently while the user completes Google / Email sign-in
  useEffect(() => {
    if (!apiBaseUrl) return;
    fetch(`${apiBaseUrl}/health`).catch(() => {});
  }, [apiBaseUrl]);

  useEffect(() => {
    if (googleResponse?.type !== 'success') return;
    const idToken =
      googleResponse.params?.id_token ??
      googleResponse.authentication?.idToken;
    if (!idToken) return;

    let active = true;
    void signInGoogle(idToken).then(async (ok) => {
      if (!active || !ok) return;
      await completeSignedInNavigation(false);
    });
    return () => {
      active = false;
    };
  }, [googleResponse, signInGoogle, completeSignedInNavigation]);

  const handleEmailSubmit = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setToast('Enter your email and password');
      return;
    }

    const ok =
      mode === 'login'
        ? await signInEmail(cleanEmail, password)
        : await signUpEmail(name.trim() || 'Budgeto User', cleanEmail, password);

    if (ok) {
      await completeSignedInNavigation(mode === 'register');
    }
  };

  const handleGooglePress = async () => {
    clearAuthError();
    const isExpoGo =
      Platform.OS !== 'web' &&
      (Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
        Constants.appOwnership === 'expo');
    if (isExpoGo) {
      setToast(
        'Google Sign-In requires the installed EAS APK (Google blocks Expo Go redirects). Use Email/Password here or install the APK.'
      );
      return;
    }
    if (Platform.OS === 'android' && !API_CONFIG.googleClientIds.android) {
      setToast(
        'Missing Android OAuth Client ID in this build. Rebuild with eas.json env configured.'
      );
      return;
    }
    if (!hasGoogleConfig) {
      setToast(
        'Add EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in root .env to enable Google login'
      );
      return;
    }
    const result = await promptGoogleAsync();
    if (result?.type === 'error') {
      setToast(
        result.error?.message ||
          'Google Sign-In failed. Check Android SHA-1 & Custom URI scheme.'
      );
    }
  };

  return (
    <LuxuryCanvas>
      <Stack.Screen
        options={{
          title: 'Budgeto Cloud & Auth',
          headerStyle: { backgroundColor: colors.heroDeepStart },
          headerTintColor: colors.white,
        }}
      />

      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 24}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{
            padding: spacing.xl,
            paddingBottom: 60,
            gap: spacing.md,
          }}
          keyboardShouldPersistTaps="handled"
        >
        {/* Signed-in Profile OR Sign In / Google Auth */}
        {!authHydrated ? (
          <Card glass>
            <View style={{ gap: spacing.md }}>
              <Skeleton height={22} width="55%" />
              <Skeleton height={14} width="80%" />
              <Skeleton height={44} />
              <Skeleton height={44} />
            </View>
          </Card>
        ) : token && user ? (
          <Card glass>
            <View style={styles.rowBetween}>
              <View style={styles.rowCenter}>
                <View
                  style={[
                    styles.avatarCircle,
                    { backgroundColor: colors.primarySoft },
                  ]}
                >
                  <UserCheck size={20} color={colors.primary} />
                </View>
                <View style={{ marginLeft: spacing.md }}>
                  <Text style={[typography.heading, { color: colors.text }]}>
                    {user.name}
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    {user.email}
                  </Text>
                </View>
              </View>

              <Chip
                label={user.authProvider === 'google' ? 'Google' : 'Cloud'}
                selected
                accentColor={colors.success}
              />
            </View>

            <View
              style={[
                styles.syncStatusBox,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                  borderRadius: radii.chip,
                  marginTop: spacing.lg,
                },
              ]}
            >
              <Cloud size={16} color={colors.periwinkle} />
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginLeft: 8, flex: 1 },
                ]}
              >
                {lastSyncedAt
                  ? `Last synced on ${formatDisplayDate(lastSyncedAt.slice(0, 10))}`
                  : 'Ready to sync with MongoDB Atlas'}
              </Text>
            </View>

            <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
              <Button
                label="Push Local Data to Cloud"
                loading={authBusy}
                leftIcon={<CloudUpload size={16} color={colors.white} />}
                onPress={async () => {
                  const res = await pushLocalToCloud();
                  setToast(
                    res.ok
                      ? 'Local wallet backed up to MongoDB Atlas'
                      : res.error ?? 'Push failed'
                  );
                }}
              />
              <Button
                label="Pull Cloud Snapshot to Device"
                variant="secondary"
                loading={authBusy}
                leftIcon={<CloudDownload size={16} color={colors.primary} />}
                onPress={async () => {
                  const res = await pullCloudToLocal();
                  if (!res.ok) {
                    setToast(res.error ?? 'Pull failed');
                  } else if (!res.hadData) {
                    setToast('No cloud backup saved yet — Push first');
                  } else {
                    setToast('Restored latest snapshot from MongoDB Atlas');
                  }
                }}
              />
              <Button
                label="Sign Out"
                variant="ghost"
                leftIcon={<LogOut size={16} color={colors.danger} />}
                onPress={async () => {
                  await signOut();
                  setToast('Signed out (local device data preserved)');
                }}
              />
              {user.authProvider !== 'google' ? (
                <>
                  <Button
                    label={
                      showChangePassword ? 'Hide Change Password' : 'Change Password'
                    }
                    variant="ghost"
                    leftIcon={<KeyRound size={16} color={colors.muted} />}
                    onPress={() => setShowChangePassword((prev) => !prev)}
                  />
                  {showChangePassword ? (
                    <View
                      style={{
                        gap: spacing.sm,
                        paddingTop: spacing.xs,
                      }}
                    >
                      <TextInput
                        value={currentPassword}
                        onChangeText={setCurrentPassword}
                        secureTextEntry
                        placeholder="Current password"
                        placeholderTextColor={colors.muted}
                        style={[
                          styles.input,
                          typography.bodyMedium,
                          {
                            color: colors.text,
                            borderColor: colors.border,
                            backgroundColor: colors.surfaceElevated,
                            borderRadius: radii.chip,
                          },
                        ]}
                      />
                      <TextInput
                        value={newPassword}
                        onChangeText={setNewPassword}
                        secureTextEntry
                        placeholder="New password (min 8 characters)"
                        placeholderTextColor={colors.muted}
                        style={[
                          styles.input,
                          typography.bodyMedium,
                          {
                            color: colors.text,
                            borderColor: colors.border,
                            backgroundColor: colors.surfaceElevated,
                            borderRadius: radii.chip,
                          },
                        ]}
                      />
                      <Button
                        label="Update Password"
                        loading={authBusy}
                        onPress={async () => {
                          if (!currentPassword || newPassword.length < 8) {
                            setToast(
                              'Enter current password and a new 8+ character password'
                            );
                            return;
                          }
                          const res = await changePassword(
                            currentPassword,
                            newPassword
                          );
                          if (res.ok) {
                            setCurrentPassword('');
                            setNewPassword('');
                            setShowChangePassword(false);
                            setToast('Password updated successfully');
                          } else {
                            setToast(res.error ?? 'Could not update password');
                          }
                        }}
                      />
                    </View>
                  ) : null}
                </>
              ) : null}
              <Button
                label="Delete Cloud Account"
                variant="ghost"
                leftIcon={<Trash2 size={16} color={colors.danger} />}
                onPress={() => setDeleteDialogOpen(true)}
              />
            </View>
          </Card>
        ) : (
          <Card glass>
            <View style={styles.rowCenter}>
              <ShieldCheck size={20} color={colors.primary} />
              <Text
                style={[
                  typography.heading,
                  { color: colors.text, marginLeft: 8 },
                ]}
              >
                Sign In for MongoDB Cloud Sync
              </Text>
            </View>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, marginTop: 4, marginBottom: spacing.md },
              ]}
            >
              Back up and sync budgets, goals, loans, and trades across devices.
            </Text>

            <Button
              label="Continue with Google"
              variant="white"
              loading={authBusy}
              disabled={hasGoogleConfig && !googleRequest}
              onPress={() => void handleGooglePress()}
            />

            {!hasGoogleConfig ? (
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 6, fontSize: 11 },
                ]}
              >
                Google Sign-In is unavailable on this build. Sign in with Email
                below.
              </Text>
            ) : null}

            <View style={[styles.dividerRow, { marginVertical: spacing.lg }]}>
              <View style={[styles.line, { backgroundColor: colors.border }]} />
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginHorizontal: 10 },
                ]}
              >
                OR EMAIL
              </Text>
              <View style={[styles.line, { backgroundColor: colors.border }]} />
            </View>

            <SegmentedControl<AuthMode>
              value={mode}
              onChange={(m) => {
                setMode(m);
                clearAuthError();
              }}
              options={[
                { label: 'Sign In', value: 'login' },
                { label: 'Create Account', value: 'register' },
              ]}
            />

            <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
              {mode === 'register' ? (
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Full Name"
                  placeholderTextColor={colors.muted}
                  style={[
                    styles.input,
                    typography.bodyMedium,
                    {
                      color: colors.text,
                      borderColor: colors.border,
                      backgroundColor: colors.surfaceElevated,
                      borderRadius: radii.chip,
                    },
                  ]}
                />
              ) : null}

              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="Email address"
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  typography.bodyMedium,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.chip,
                  },
                ]}
              />

              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder={
                  mode === 'register'
                    ? 'Password (min 8 characters)'
                    : 'Password'
                }
                placeholderTextColor={colors.muted}
                style={[
                  styles.input,
                  typography.bodyMedium,
                  {
                    color: colors.text,
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.chip,
                  },
                ]}
              />

              {authError ? (
                <Text style={[typography.caption, { color: colors.danger }]}>
                  {authError}
                </Text>
              ) : null}

              <Button
                label={mode === 'login' ? 'Sign In with Email' : 'Create Cloud Account'}
                loading={authBusy}
                onPress={() => void handleEmailSubmit()}
              />
            </View>
          </Card>
        )}
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmDialog
        visible={deleteDialogOpen}
        title="Delete cloud account?"
        message="This permanently removes your cloud login and synced backup from the server. Your offline data on this phone stays untouched."
        confirmLabel="Delete Account"
        destructive
        onCancel={() => setDeleteDialogOpen(false)}
        onConfirm={async () => {
          setDeleteDialogOpen(false);
          const res = await deleteAccount();
          if (res.ok) {
            setToast('Cloud account permanently deleted');
          } else {
            setToast(res.error ?? 'Could not delete cloud account');
          }
        }}
      />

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
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncStatusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    padding: 12,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  line: {
    flex: 1,
    height: 1,
  },
});
