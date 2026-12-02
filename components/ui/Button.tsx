import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight } from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useAppTheme } from '@/theme';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'white'
  | 'obsidian';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  /** Renders detached circular arrow badge next to pill button (editorial onboarding CTA) */
  withArrowCircle?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  haptic?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  withArrowCircle = false,
  fullWidth = false,
  style,
  accessibilityLabel,
  accessibilityHint,
  haptic = true,
}: ButtonProps) {
  const { colors, typography, radii, spacing, minTouchTarget, reducedMotion } =
    useAppTheme();
  const scale = useSharedValue(1);

  const isDisabled = disabled || loading;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (!reducedMotion && !isDisabled) {
      scale.set(withSpring(0.97, { damping: 18, stiffness: 320 }));
    }
  };

  const handlePressOut = () => {
    if (!reducedMotion) {
      scale.set(withSpring(1, { damping: 18, stiffness: 320 }));
    }
  };

  const handlePress = () => {
    if (isDisabled) return;
    if (haptic) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress();
  };

  const textColor =
    variant === 'primary' || variant === 'danger' || variant === 'obsidian'
      ? colors.white
      : variant === 'white'
      ? colors.obsidian
      : variant === 'secondary'
      ? colors.primary
      : colors.text;

  const content = (
    <View style={styles.contentRow}>
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <>
          {leftIcon ? <View style={styles.iconLeft}>{leftIcon}</View> : null}
          <Text
            style={[
              typography.bodySemibold,
              { color: textColor },
              isDisabled && styles.disabledText,
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
          {rightIcon ? <View style={styles.iconRight}>{rightIcon}</View> : null}
        </>
      )}
    </View>
  );

  const baseContainerStyle: ViewStyle = {
    minHeight: Math.max(50, minTouchTarget),
    borderRadius: radii.button,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: isDisabled ? 0.55 : 1,
    alignSelf: fullWidth ? 'stretch' : 'auto',
    flex: withArrowCircle ? 1 : undefined,
  };

  const mainPill =
    variant === 'primary' ? (
      <LinearGradient
        colors={[colors.primary, colors.primaryGradientEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={baseContainerStyle}
      >
        {content}
      </LinearGradient>
    ) : (
      <View
        style={[
          baseContainerStyle,
          variant === 'secondary' && {
            backgroundColor: colors.primarySoft,
          },
          variant === 'ghost' && {
            backgroundColor: 'transparent',
          },
          variant === 'danger' && {
            backgroundColor: colors.danger,
          },
          variant === 'white' && {
            backgroundColor: colors.white,
          },
          variant === 'obsidian' && {
            backgroundColor: colors.obsidian,
          },
        ]}
      >
        {content}
      </View>
    );

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        animatedStyle,
        fullWidth && styles.fullWidth,
        withArrowCircle && styles.splitRow,
        style,
      ]}
    >
      {mainPill}
      {withArrowCircle ? (
        <View
          style={[
            styles.arrowCircle,
            {
              backgroundColor:
                variant === 'white' ? colors.white : colors.obsidian,
            },
          ]}
        >
          <ArrowRight
            size={20}
            color={variant === 'white' ? colors.obsidian : colors.white}
          />
        </View>
      ) : null}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: '100%',
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconLeft: {
    marginRight: 8,
  },
  iconRight: {
    marginLeft: 8,
  },
  disabledText: {
    opacity: 0.9,
  },
  arrowCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
