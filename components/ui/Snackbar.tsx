import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/theme';

interface SnackbarProps {
  visible: boolean;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
  durationMs?: number;
  tone?: 'default' | 'success' | 'danger';
}

export function Snackbar({
  visible,
  message,
  actionLabel,
  onAction,
  onDismiss,
  durationMs = 4000,
  tone = 'default',
}: SnackbarProps) {
  const { colors, typography, radii, spacing, minTouchTarget, reducedMotion } =
    useAppTheme();
  const insets = useSafeAreaInsets();
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!visible) {
      opacity.value = 0;
      return;
    }

    opacity.value = reducedMotion ? 1 : withTiming(1, { duration: 180 });
    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);

    return () => clearTimeout(timer);
  }, [visible, durationMs, onDismiss, opacity, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  if (!visible) {
    return null;
  }

  const backgroundColor =
    tone === 'success'
      ? colors.success
      : tone === 'danger'
      ? colors.danger
      : '#111827';

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { bottom: Math.max(insets.bottom, 16) + 72 },
        animatedStyle,
      ]}
    >
      <View
        style={[
          styles.toast,
          {
            backgroundColor,
            borderRadius: radii.button,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
          },
        ]}
        accessibilityLiveRegion="polite"
      >
        <Text
          style={[typography.bodyMedium, { color: colors.white, flex: 1 }]}
          numberOfLines={2}
        >
          {message}
        </Text>
        {actionLabel && onAction ? (
          <Pressable
            onPress={() => {
              onAction();
              onDismiss();
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            style={[styles.action, { minHeight: minTouchTarget }]}
          >
            <Text style={[typography.bodySemibold, { color: '#A5B4FC' }]}>
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 100,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  action: {
    marginLeft: 12,
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
});

