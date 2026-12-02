import React, { useEffect } from 'react';
import { DimensionValue, StyleProp, View, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useAppTheme } from '@/theme';

interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export function Skeleton({
  width = '100%',
  height = 20,
  borderRadius,
  style,
}: SkeletonProps) {
  const { colors, radii, reducedMotion } = useAppTheme();
  const opacity = useSharedValue(0.65);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 0.75;
      return;
    }
    opacity.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
  }, [opacity, reducedMotion]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View
      accessible={false}
      style={[
        {
          width,
          height,
          borderRadius: borderRadius ?? radii.sm,
          overflow: 'hidden',
          backgroundColor: colors.skeletonBase,
        },
        style,
      ]}
    >
      <Animated.View
        style={[
          {
            flex: 1,
            backgroundColor: colors.skeletonHighlight,
          },
          animatedStyle,
        ]}
      />
    </View>
  );
}

