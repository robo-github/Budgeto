import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ProgressBar } from '@/components/charts';
import { useAppTheme } from '@/theme';

interface OnboardingHeaderProps {
  step: number;
  totalSteps: number;
  onBack?: () => void;
}

export function OnboardingHeader({
  step,
  totalSteps,
  onBack,
}: OnboardingHeaderProps) {
  const router = useRouter();
  const { colors, typography, spacing, radii, minTouchTarget } = useAppTheme();

  return (
    <View style={[styles.container, { paddingHorizontal: spacing.xl }]}>
      <Pressable
        onPress={onBack ?? (() => router.back())}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        style={[
          styles.backBtn,
          {
            minWidth: minTouchTarget,
            minHeight: minTouchTarget,
            borderRadius: radii.pill,
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
          },
        ]}
      >
        <ChevronLeft size={20} color={colors.text} />
      </Pressable>

      <View style={styles.progressWrapper}>
        <ProgressBar
          progress={step / totalSteps}
          height={6}
          accessibilityLabel={`Step ${step} of ${totalSteps}`}
        />
      </View>

      <Text style={[typography.caption, { color: colors.muted, minWidth: 36, textAlign: 'right' }]}>
        {step}/{totalSteps}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 12,
  },
  backBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressWrapper: {
    flex: 1,
  },
});

