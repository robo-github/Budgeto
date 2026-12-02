import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';

import { useAppTheme } from '@/theme';

import { GlassSurface } from './GlassSurface';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  gradient?: boolean;
  glass?: boolean;
  glassTone?: 'surface' | 'hero';
  tinted?: boolean;
  padded?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}

export function Card({
  children,
  style,
  gradient = false,
  glass = false,
  glassTone = 'surface',
  tinted = false,
  padded = true,
  onPress,
  accessibilityLabel,
}: CardProps) {
  const { colors, radii, spacing, shadows, isDark } = useAppTheme();

  const cardStyle: ViewStyle = {
    borderRadius: radii.card,
    padding: padded ? spacing.xl : 0,
    backgroundColor: tinted ? colors.surfaceElevated : colors.card,
    borderWidth: isDark && !gradient ? 1 : 0,
    borderColor: colors.border,
    ...(!isDark && !tinted ? shadows.card : {}),
  };

  if (glass) {
    const glassView = (
      <GlassSurface
        tone={glassTone}
        borderRadius={radii.card}
        style={onPress ? undefined : style}
        contentStyle={{ padding: padded ? spacing.xl : 0 }}
      >
        {children}
      </GlassSurface>
    );

    if (onPress) {
      return (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [style, pressed && styles.pressed]}
        >
          {glassView}
        </Pressable>
      );
    }

    return glassView;
  }

  if (gradient) {
    const gradientView = (
      <LinearGradient
        colors={[
          colors.heroDeepStart,
          colors.heroCobaltMid,
          colors.primaryGradientEnd,
        ]}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[cardStyle, shadows.floating, styles.overflowHidden, style]}
      >
        {children}
      </LinearGradient>
    );

    if (onPress) {
      return (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [pressed && styles.pressed]}
        >
          {gradientView}
        </Pressable>
      );
    }

    return gradientView;
  }

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [cardStyle, pressed && styles.pressed, style]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={[cardStyle, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  overflowHidden: {
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.92,
  },
});
