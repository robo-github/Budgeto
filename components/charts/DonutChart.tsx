import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  SharedValue,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useAppTheme } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  slices: DonutSlice[];
  size?: number;
  strokeWidth?: number;
  centerTitle?: string;
  centerSubtitle?: string;
}

interface AnimatedDonutArcProps {
  size: number;
  radius: number;
  circumference: number;
  strokeWidth: number;
  color: string;
  arcLength: number;
  rotation: number;
  reveal: SharedValue<number>;
}

function AnimatedDonutArc({
  size,
  radius,
  circumference,
  strokeWidth,
  color,
  arcLength,
  rotation,
  reveal,
}: AnimatedDonutArcProps) {
  const animatedProps = useAnimatedProps(() => ({
    strokeDasharray: `${arcLength * reveal.value} ${circumference}`,
  }));

  return (
    <AnimatedCircle
      cx={size / 2}
      cy={size / 2}
      r={radius}
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="butt"
      fill="none"
      rotation={rotation}
      origin={`${size / 2}, ${size / 2}`}
      animatedProps={animatedProps}
    />
  );
}

export function DonutChart({
  slices,
  size = 180,
  strokeWidth = 22,
  centerTitle,
  centerSubtitle,
}: DonutChartProps) {
  const { colors, typography, tabularNums, reducedMotion } = useAppTheme();

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = slices.reduce((sum, slice) => sum + Math.max(0, slice.value), 0);

  const reveal = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      reveal.set(1);
      return;
    }
    reveal.set(0);
    reveal.set(withTiming(1, { duration: 600 }));
  }, [total, reducedMotion, reveal]);

  const computedArcs = slices.reduce<
    {
      id: string;
      color: string;
      arcLength: number;
      rotation: number;
      nextOffset: number;
    }[]
  >((acc, slice) => {
    const safeValue = Math.max(0, slice.value);
    if (safeValue === 0 || total <= 0) {
      return acc;
    }
    const prevOffset = acc.length > 0 ? acc[acc.length - 1]!.nextOffset : 0;
    const fraction = safeValue / total;
    const arcLength = fraction * circumference;
    const rotation = -90 + prevOffset * 360;
    acc.push({
      id: slice.id,
      color: slice.color,
      arcLength,
      rotation,
      nextOffset: prevOffset + fraction,
    });
    return acc;
  }, []);

  return (
    <View
      style={[styles.container, { width: size, height: size }]}
      accessible
      accessibilityLabel={
        centerTitle
          ? `${centerTitle} ${centerSubtitle ?? ''}`.trim()
          : 'Budget distribution donut chart'
      }
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={colors.surfaceElevated}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {computedArcs.map((arc) => (
          <AnimatedDonutArc
            key={arc.id}
            size={size}
            radius={radius}
            circumference={circumference}
            strokeWidth={strokeWidth}
            color={arc.color}
            arcLength={arc.arcLength}
            rotation={arc.rotation}
            reveal={reveal}
          />
        ))}
      </Svg>

      {centerTitle || centerSubtitle ? (
        <View style={styles.centerLabel} pointerEvents="none">
          {centerSubtitle ? (
            <Text style={[typography.caption, { color: colors.muted }]}>
              {centerSubtitle}
            </Text>
          ) : null}
          {centerTitle ? (
            <Text
              style={[
                typography.heading,
                tabularNums,
                { color: colors.text, marginTop: 2 },
              ]}
              numberOfLines={1}
            >
              {centerTitle}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabel: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
});
