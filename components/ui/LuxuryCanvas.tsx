import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useAppTheme } from '@/theme';

interface LuxuryCanvasProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  variant?: 'default' | 'subtle';
}

/**
 * Full-bleed Obsidian dark mesh background using standard SVG radial gradients
 * with viewBox stretching so ambient cobalt & violet highlights fade seamlessly.
 */
export function LuxuryCanvas({
  children,
  style,
  variant = 'default',
}: LuxuryCanvasProps) {
  const { isDark } = useAppTheme();

  const baseColors: [string, string, string] = isDark
    ? ['#05050B', '#080B18', '#05050A']
    : ['#F4F6FC', '#ECEFF9', '#F2EEFA'];

  const cobaltPeak = isDark ? (variant === 'subtle' ? '0.16' : '0.24') : '0.10';
  const violetPeak = isDark ? (variant === 'subtle' ? '0.12' : '0.18') : '0.09';
  const sapphirePeak = isDark ? '0.12' : '0.06';

  return (
    <View style={[styles.root, style]}>
      <LinearGradient
        colors={baseColors}
        locations={[0, 0.5, 1]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        <Defs>
          <RadialGradient
            id="luxury-cobalt-glow"
            cx="82%"
            cy="14%"
            r="60%"
            fx="82%"
            fy="14%"
          >
            <Stop offset="0%" stopColor="#383BFF" stopOpacity={cobaltPeak} />
            <Stop offset="48%" stopColor="#1B2A8F" stopOpacity="0.08" />
            <Stop offset="100%" stopColor="#05050B" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient
            id="luxury-violet-glow"
            cx="14%"
            cy="52%"
            r="56%"
            fx="14%"
            fy="52%"
          >
            <Stop offset="0%" stopColor="#6729FF" stopOpacity={violetPeak} />
            <Stop offset="52%" stopColor="#35178F" stopOpacity="0.06" />
            <Stop offset="100%" stopColor="#05050B" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient
            id="luxury-bottom-glow"
            cx="60%"
            cy="92%"
            r="58%"
            fx="60%"
            fy="92%"
          >
            <Stop offset="0%" stopColor="#1B329B" stopOpacity={sapphirePeak} />
            <Stop offset="58%" stopColor="#0B1340" stopOpacity="0.04" />
            <Stop offset="100%" stopColor="#05050B" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#luxury-cobalt-glow)" />
        <Rect x="0" y="0" width="100" height="100" fill="url(#luxury-violet-glow)" />
        <Rect x="0" y="0" width="100" height="100" fill="url(#luxury-bottom-glow)" />
      </Svg>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
  },
});
