import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { useAppTheme } from '@/theme';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  leftIcon?: React.ReactNode;
  accentColor?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Chip({
  label,
  selected = false,
  onPress,
  leftIcon,
  accentColor,
  style,
  accessibilityLabel,
}: ChipProps) {
  const { colors, typography, radii, spacing, minTouchTarget } = useAppTheme();
  const activeColor = accentColor ?? colors.primary;

  const containerStyle: ViewStyle = {
    minHeight: minTouchTarget,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: selected ? activeColor : colors.surfaceElevated,
    borderWidth: 1,
    borderColor: selected ? activeColor : colors.border,
  };

  const inner = (
    <>
      {leftIcon ? <View style={styles.icon}>{leftIcon}</View> : null}
      <Text
        style={[
          typography.caption,
          {
            color: selected ? colors.white : colors.text,
            fontSize: 13,
          },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </>
  );

  if (!onPress) {
    return <View style={[containerStyle, style]}>{inner}</View>;
  }

  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [containerStyle, pressed && styles.pressed, style]}
    >
      {inner}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  icon: {
    marginRight: 6,
  },
  pressed: {
    opacity: 0.85,
  },
});

