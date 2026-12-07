import { useRouter } from 'expo-router';
import { Compass } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, LuxuryCanvas } from '@/components';
import { useAppTheme } from '@/theme';

export default function NotFoundScreen() {
  const router = useRouter();
  const { colors, typography, spacing } = useAppTheme();

  return (
    <LuxuryCanvas>
      <View style={styles.container}>
        <Card glass style={{ width: '100%', maxWidth: 380 }}>
          <View style={{ alignItems: 'center', gap: spacing.md }}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: colors.primarySoft },
              ]}
            >
              <Compass size={26} color={colors.primary} />
            </View>
            <Text style={[typography.title, { color: colors.text }]}>
              Page Not Found
            </Text>
            <Text
              style={[
                typography.body,
                { color: colors.muted, textAlign: 'center' },
              ]}
            >
              This screen could not be opened or has moved. Return safely to
              your Budgeto home screen.
            </Text>
            <Button
              label="Go to Home"
              fullWidth
              onPress={() => router.replace('/(tabs)')}
            />
          </View>
        </Card>
      </View>
    </LuxuryCanvas>
  );
}

const styles = StyleSheet.create({
  container: {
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
