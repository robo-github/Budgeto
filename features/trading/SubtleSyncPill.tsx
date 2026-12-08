import { RefreshCw } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text } from 'react-native';

import { useAppTheme } from '@/theme';

interface SubtleSyncPillProps {
  visible: boolean;
  label?: string;
}

/**
 * Compact, low-distraction syncing pill with a gentle fade and smooth spin
 * animation for pull-to-refresh and background Notion updates.
 */
export function SubtleSyncPill({
  visible,
  label = 'Refreshing...',
}: SubtleSyncPillProps) {
  const { colors, typography } = useAppTheme();
  const [mounted, setMounted] = useState(visible);
  const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let spinLoop: Animated.CompositeAnimation | null = null;

    if (visible) {
      setMounted(true);
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }).start();

      spin.setValue(0);
      spinLoop = Animated.loop(
        Animated.timing(spin, {
          toValue: 1,
          duration: 950,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      spinLoop.start();
    } else {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }

    return () => {
      spinLoop?.stop();
    };
  }, [visible, opacity, spin]);

  if (!mounted) return null;

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Animated.View
      style={[
        styles.pill,
        {
          opacity,
          backgroundColor: colors.surfaceElevated,
          borderColor: colors.glassBorder,
        },
      ]}
      pointerEvents="none"
    >
      <Animated.View style={{ transform: [{ rotate }] }}>
        <RefreshCw size={13} color={colors.periwinkle} />
      </Animated.View>
      <Text style={[typography.caption, { color: colors.periwinkle }]}>
        {label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
});
