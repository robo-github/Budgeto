import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { LuxuryCanvas } from '@/components';
import { useAppTheme } from '@/theme';

WebBrowser.maybeCompleteAuthSession();

/**
 * Handles native/web OAuth deep-link redirects (e.g. budgeto:///oauthredirect or
 * com.anand.budgeto:/oauthredirect) so Expo Router never shows "Unmatched Route"
 * while AuthSession exchanges the Google authorization code in the background.
 */
export default function OAuthRedirectScreen() {
  const router = useRouter();
  const { colors, typography } = useAppTheme();

  useEffect(() => {
    WebBrowser.maybeCompleteAuthSession();
    const timer = setTimeout(() => {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/account');
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [router]);

  return (
    <LuxuryCanvas>
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[typography.bodyMedium, { color: colors.text, marginTop: 14 }]}>
          Completing Google Sign-In...
        </Text>
      </View>
    </LuxuryCanvas>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
});
