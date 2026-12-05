import { useSegments } from 'expo-router';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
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
  const { colors, typography, spacing, minTouchTarget, reducedMotion } =
    useAppTheme();
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const inTabs = segments[0] === '(tabs)';
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(14);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardHeight(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!visible) {
      opacity.value = 0;
      translateY.value = 14;
      return;
    }

    if (reducedMotion) {
      opacity.value = 1;
      translateY.value = 0;
    } else {
      opacity.value = withTiming(1, {
        duration: 180,
        easing: Easing.out(Easing.cubic),
      });
      translateY.value = withTiming(0, {
        duration: 200,
        easing: Easing.out(Easing.cubic),
      });
    }

    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);

    return () => clearTimeout(timer);
  }, [visible, durationMs, onDismiss, opacity, translateY, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  if (!visible) {
    return null;
  }

  const accentColor =
    tone === 'success'
      ? colors.success
      : tone === 'danger'
        ? colors.danger
        : colors.periwinkle;

  const badgeBg =
    tone === 'success'
      ? 'rgba(16, 185, 129, 0.16)'
      : tone === 'danger'
        ? 'rgba(239, 68, 68, 0.16)'
        : 'rgba(151, 178, 255, 0.16)';

  const borderTint =
    tone === 'success'
      ? 'rgba(16, 185, 129, 0.42)'
      : tone === 'danger'
        ? 'rgba(239, 68, 68, 0.42)'
        : 'rgba(151, 178, 255, 0.28)';

  const IconComp =
    tone === 'success' ? CheckCircle2 : tone === 'danger' ? AlertCircle : Info;

  const bottomOffset =
    keyboardHeight > 0
      ? keyboardHeight + 12
      : inTabs
        ? Math.max(insets.bottom, 12) + 64
        : Math.max(insets.bottom, 14);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { bottom: bottomOffset },
        animatedStyle,
      ]}
    >
      <Pressable
        onPress={onDismiss}
        style={[
          styles.toast,
          {
            backgroundColor: 'rgba(11, 15, 34, 0.95)',
            borderColor: borderTint,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm + 2,
          },
        ]}
        accessibilityLiveRegion="polite"
      >
        <View style={[styles.iconBadge, { backgroundColor: badgeBg }]}>
          <IconComp size={16} color={accentColor} />
        </View>

        <Text
          style={[
            typography.bodyMedium,
            { color: '#F8FAFC', flex: 1, marginLeft: spacing.sm },
          ]}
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
            style={[
              styles.action,
              {
                minHeight: minTouchTarget - 10,
                backgroundColor: 'rgba(151, 178, 255, 0.16)',
              },
            ]}
          >
            <Text style={[typography.caption, { color: colors.periwinkle, fontWeight: '700' }]}>
              {actionLabel}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={onDismiss}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Dismiss notification"
            style={styles.closeBtn}
          >
            <X size={14} color="rgba(226, 232, 240, 0.65)" />
          </Pressable>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 100,
    alignItems: 'center',
  },
  toast: {
    width: '100%',
    maxWidth: 460,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 18,
    elevation: 10,
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    marginLeft: 10,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  closeBtn: {
    marginLeft: 8,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
