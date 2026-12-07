import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
} from '@expo-google-fonts/outfit';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import * as LocalAuthentication from 'expo-local-authentication';
import { ErrorBoundaryProps, Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Lock } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Button, Card, LuxuryCanvas } from '@/components';
import { refreshStaleApiDataInBackground } from '@/lib/api';
import {
  ensureNotificationHandlerConfigured,
  syncRollingNotifications,
} from '@/lib/notifications';
import { useAuthStore, useFinanceStore } from '@/store';
import { ThemeProvider, useAppTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync();

export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <LuxuryCanvas>
          <View style={lockStyles.centerWrap}>
            <Card glass style={{ width: '100%', maxWidth: 360 }}>
              <View style={{ alignItems: 'center', gap: 12 }}>
                <Text
                  style={{
                    color: '#F8FAFC',
                    fontSize: 20,
                    fontWeight: '700',
                    textAlign: 'center',
                  }}
                >
                  Something went wrong
                </Text>
                <Text
                  style={{
                    color: '#94A3B8',
                    fontSize: 14,
                    textAlign: 'center',
                  }}
                >
                  An unexpected error occurred. Your local wallet data is safe.
                </Text>
                <Button label="Try Again" fullWidth onPress={retry} />
              </View>
            </Card>
          </View>
        </LuxuryCanvas>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const { colors, typography, spacing, isDark, setThemeMode } = useAppTheme();
  const router = useRouter();
  const segments = useSegments();

  const isHydrated = useFinanceStore((s) => s.isHydrated);
  const settings = useFinanceStore((s) => s.settings);
  const loans = useFinanceStore((s) => s.loans);
  const incomeStreams = useFinanceStore((s) => s.incomeStreams);
  const holdings = useFinanceStore((s) => s.holdings);
  const recurringExpenses = useFinanceStore((s) => s.recurringExpenses);
  const hydrate = useFinanceStore((s) => s.hydrate);
  const hydrateAuth = useAuthStore((s) => s.hydrateAuth);
  const authHydrated = useAuthStore((s) => s.authHydrated);
  const authToken = useAuthStore((s) => s.token);

  const [sessionUnlocked, setSessionUnlocked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const appStateRef = useRef(AppState.currentState);

  const onboardingCompleted = settings.onboardingCompleted;
  const demoDataEnabled = settings.demoDataEnabled;
  const storedThemeMode = settings.themeMode;
  const biometricLockEnabled = settings.biometricLockEnabled;

  useEffect(() => {
    void hydrate();
    void hydrateAuth();
  }, [hydrate, hydrateAuth]);

  useEffect(() => {
    if (isHydrated) {
      setThemeMode(storedThemeMode);
    }
  }, [isHydrated, storedThemeMode, setThemeMode]);

  useEffect(() => {
    if (!isHydrated || !authHydrated) return;
    const allowBeforeReady =
      segments[0] === '(onboarding)' ||
      segments[0] === 'account' ||
      segments[0] === 'oauthredirect';
    const needsAuthFirst = !authToken && !demoDataEnabled;
    if ((needsAuthFirst || !onboardingCompleted) && !allowBeforeReady) {
      router.replace('/(onboarding)/welcome');
    }
  }, [
    isHydrated,
    authHydrated,
    authToken,
    demoDataEnabled,
    onboardingCompleted,
    segments,
    router,
  ]);

  useEffect(() => {
    if (!isHydrated) return;
    void refreshStaleApiDataInBackground(holdings);
  }, [isHydrated, holdings]);

  useEffect(() => {
    ensureNotificationHandlerConfigured();
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    void syncRollingNotifications({
      settings,
      loans,
      incomeStreams,
      holdings,
      recurringExpenses,
    });
  }, [isHydrated, settings, loans, incomeStreams, holdings, recurringExpenses]);

  const runBiometricAuth = useCallback(async () => {
    if (Platform.OS === 'web') {
      return { unlocked: true, error: null as string | null };
    }
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !enrolled) {
        return { unlocked: true, error: null as string | null };
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Budgeto',
        fallbackLabel: 'Use device passcode',
        disableDeviceFallback: false,
      });
      return result.success
        ? { unlocked: true, error: null as string | null }
        : {
          unlocked: false,
          error: 'Authentication cancelled. Tap below to unlock.',
        };
    } catch {
      return {
        unlocked: false,
        error: 'Biometric check failed. Tap below to retry.',
      };
    }
  }, []);

  const promptBiometrics = useCallback(async () => {
    setAuthError(null);
    const res = await runBiometricAuth();
    if (res.unlocked) {
      setSessionUnlocked(true);
    } else if (res.error) {
      setAuthError(res.error);
    }
  }, [runBiometricAuth]);

  useEffect(() => {
    if (
      Platform.OS === 'web' ||
      !isHydrated ||
      !biometricLockEnabled ||
      sessionUnlocked
    ) {
      return;
    }
    let active = true;
    void runBiometricAuth().then((res) => {
      if (!active) return;
      if (res.unlocked) {
        setSessionUnlocked(true);
        setAuthError(null);
      } else if (res.error) {
        setAuthError(res.error);
      }
    });
    return () => {
      active = false;
    };
  }, [isHydrated, biometricLockEnabled, sessionUnlocked, runBiometricAuth]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (prev?.match(/inactive|background/) && nextState === 'active') {
        void refreshStaleApiDataInBackground(holdings);
        if (Platform.OS !== 'web' && biometricLockEnabled) {
          setSessionUnlocked(false);
        }
      }
    });
    return () => sub.remove();
  }, [biometricLockEnabled, holdings]);

  if (!isHydrated) {
    return null;
  }

  const showLockGate =
    Platform.OS !== 'web' && biometricLockEnabled && !sessionUnlocked;

  if (showLockGate) {
    return (
      <LuxuryCanvas>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={lockStyles.centerWrap}>
          <Card glass style={{ width: '100%', maxWidth: 360 }}>
            <View style={{ alignItems: 'center', gap: spacing.md }}>
              <View
                style={[
                  lockStyles.iconCircle,
                  { backgroundColor: colors.primarySoft },
                ]}
              >
                <Lock size={26} color={colors.primary} />
              </View>
              <Text style={[typography.title, { color: colors.text }]}>
                Budgeto Locked
              </Text>
              <Text
                style={[
                  typography.body,
                  { color: colors.muted, textAlign: 'center' },
                ]}
              >
                Verify with biometrics or device passcode to access your finances.
              </Text>
              {authError ? (
                <Text
                  style={[
                    typography.caption,
                    { color: colors.warning, textAlign: 'center' },
                  ]}
                >
                  {authError}
                </Text>
              ) : null}
              <Button
                label="Unlock Budgeto"
                withArrowCircle
                onPress={() => void promptBiometrics()}
              />
            </View>
          </Card>
        </View>
      </LuxuryCanvas>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="(onboarding)" options={{ headerShown: false }} />
        <Stack.Screen
          name="settings"
          options={{
            headerShown: true,
            title: 'Settings',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="setting/[section]"
          options={{
            headerShown: true,
            title: 'Settings',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="bucket/[id]"
          options={{
            headerShown: true,
            title: 'Bucket Details',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="goal/[id]"
          options={{
            headerShown: true,
            title: 'Goal Details',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="expenses"
          options={{
            headerShown: true,
            title: 'Expenses',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="loans"
          options={{
            headerShown: true,
            title: 'Loans & EMIs',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="loan/[id]"
          options={{
            headerShown: true,
            title: 'Loan Details',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="trading"
          options={{
            headerShown: true,
            title: 'Trading Journal',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="portfolio"
          options={{
            headerShown: true,
            title: 'Portfolio & Invest Plans',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="account"
          options={{
            headerShown: true,
            title: 'Budgeto Cloud & Auth',
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen name="oauthredirect" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <RootNavigator />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const lockStyles = StyleSheet.create({
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
