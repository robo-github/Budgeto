import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { AppIcon } from '@/lib/icons';
import { useAppTheme } from '@/theme';

export interface GlassBubbleItem {
  id: string;
  label: string;
  icon: string;
  value: number;
  percentLabel: string;
  onPress?: () => void;
}

interface GlassBubblesProps {
  items: GlassBubbleItem[];
}

/**
 * Glassmorphic translucent bubble cluster inspired by cobalt fintech allocation visuals.
 */
export function GlassBubbles({ items }: GlassBubblesProps) {
  const { typography, tabularNums } = useAppTheme();

  const total = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);

  return (
    <View style={styles.container}>
      {items.map((item) => {
        const share = total > 0 ? Math.max(0, item.value) / total : 1 / Math.max(1, items.length);
        const diameter = Math.round(92 + share * 44); // 92..136px scaled by share
        const radius = (diameter - 6) / 2;
        const circumference = 2 * Math.PI * radius;
        const arcLength = Math.max(0.14, share) * circumference;

        return (
          <Pressable
            key={item.id}
            onPress={item.onPress}
            accessibilityRole={item.onPress ? 'button' : 'text'}
            accessibilityLabel={`${item.label} ${item.percentLabel}`}
            style={({ pressed }) => [
              styles.bubbleWrapper,
              {
                width: diameter,
                height: diameter,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Svg width={diameter} height={diameter} style={StyleSheet.absoluteFill}>
              <Defs>
                <RadialGradient id={`grad-${item.id}`} cx="35%" cy="28%" r="72%">
                  <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
                  <Stop offset="60%" stopColor="#97B2FF" stopOpacity="0.14" />
                  <Stop offset="100%" stopColor="#060611" stopOpacity="0.06" />
                </RadialGradient>
              </Defs>
              <Circle
                cx={diameter / 2}
                cy={diameter / 2}
                r={radius}
                fill={`url(#grad-${item.id})`}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth={1.2}
              />
              <Circle
                cx={diameter / 2}
                cy={diameter / 2}
                r={radius}
                stroke="#FFFFFF"
                strokeOpacity={0.85}
                strokeWidth={2.5}
                strokeDasharray={`${arcLength} ${circumference}`}
                strokeLinecap="round"
                fill="none"
                rotation={-110}
                origin={`${diameter / 2}, ${diameter / 2}`}
              />
            </Svg>

            <View style={styles.bubbleContent} pointerEvents="none">
              <AppIcon name={item.icon} size={18} color="#FFFFFF" />
              <Text
                style={[
                  typography.caption,
                  { color: 'rgba(255,255,255,0.88)', marginTop: 4, fontSize: 11 },
                ]}
                numberOfLines={1}
              >
                {item.label}
              </Text>
              <Text
                style={[
                  typography.bodySemibold,
                  tabularNums,
                  { color: '#FFFFFF', fontSize: 13 },
                ]}
              >
                {item.percentLabel}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  bubbleWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
});

