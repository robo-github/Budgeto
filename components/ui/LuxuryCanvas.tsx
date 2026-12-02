import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import { useAppTheme } from '@/theme';

interface LuxuryCanvasProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'default' | 'subtle';
}

export function LuxuryCanvas({
  children,
  style,
  variant = 'default',
}: LuxuryCanvasProps) {
  const { isDark } = useAppTheme();

  const canvasColors: [string, string, string] = isDark
    ? ['#05050F', '#0A0E24', '#0F0B24']
    : ['#F7F9FF', '#EEF2FF', '#F3EEFF'];

  const cobaltGlow: [string, string] = isDark
    ? ['rgba(56, 59, 255, 0.28)', 'rgba(56, 59, 255, 0)']
    : variant === 'subtle'
      ? ['rgba(151, 178, 255, 0.24)', 'rgba(151, 178, 255, 0)']
      : ['rgba(56, 59, 255, 0.14)', 'rgba(56, 59, 255, 0)'];

  const violetGlow: [string, string] = isDark
    ? ['rgba(103, 41, 255, 0.24)', 'rgba(103, 41, 255, 0)']
    : variant === 'subtle'
      ? ['rgba(186, 174, 255, 0.24)', 'rgba(186, 174, 255, 0)']
      : ['rgba(103, 41, 255, 0.13)', 'rgba(103, 41, 255, 0)'];

  return (
    <View style={[styles.root, style]}>
      <LinearGradient
        colors={canvasColors}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <LinearGradient
        colors={cobaltGlow}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={[styles.orb, styles.topRightOrb]}
        pointerEvents="none"
      />
      <LinearGradient
        colors={violetGlow}
        start={{ x: 0, y: 0.2 }}
        end={{ x: 1, y: 0.9 }}
        style={[styles.orb, styles.midLeftOrb]}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
  orb: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
  },
  topRightOrb: {
    top: -60,
    right: -90,
  },
  midLeftOrb: {
    top: 320,
    left: -120,
  },
});

