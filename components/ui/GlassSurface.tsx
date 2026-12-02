import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { useAppTheme } from '@/theme';

interface GlassSurfaceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  intensity?: number;
  tone?: 'surface' | 'hero' | 'pill';
  borderRadius?: number;
}

export function GlassSurface({
  children,
  style,
  contentStyle,
  intensity,
  tone = 'surface',
  borderRadius,
}: GlassSurfaceProps) {
  const { radii, shadows, isDark } = useAppTheme();
  const radius = borderRadius ?? radii.card;

  const blurIntensity =
    intensity ?? (tone === 'hero' ? 28 : tone === 'pill' ? 42 : isDark ? 34 : 46);

  const tint =
    tone === 'hero' ? 'dark' : isDark ? 'dark' : 'light';

  const overlayColors: [string, string] =
    tone === 'hero'
      ? ['rgba(255, 255, 255, 0.14)', 'rgba(151, 178, 255, 0.05)']
      : isDark
        ? ['rgba(18, 22, 46, 0.74)', 'rgba(10, 12, 26, 0.62)']
        : ['rgba(255, 255, 255, 0.84)', 'rgba(244, 246, 255, 0.64)'];

  const borderColor =
    tone === 'hero'
      ? 'rgba(255, 255, 255, 0.24)'
      : isDark
        ? 'rgba(151, 178, 255, 0.16)'
        : 'rgba(255, 255, 255, 0.85)';

  return (
    <View
      style={[
        styles.outer,
        {
          borderRadius: radius,
          borderColor,
        },
        !isDark && tone !== 'hero' ? shadows.card : undefined,
        style,
      ]}
    >
      <BlurView
        intensity={blurIntensity}
        tint={tint}
        experimentalBlurMethod={
          Platform.OS === 'android' ? 'dimezisBlurView' : undefined
        }
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={overlayColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={[styles.content, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    overflow: 'hidden',
    borderWidth: 1,
  },
  content: {
    position: 'relative',
  },
});

