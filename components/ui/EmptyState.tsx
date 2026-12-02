import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useAppTheme } from '@/theme';

import { Button } from './Button';

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  const { colors, typography, spacing } = useAppTheme();

  return (
    <View
      style={[styles.container, { padding: spacing.xxl }]}
      accessibilityRole="text"
    >
      <View
        style={[
          styles.illustration,
          { backgroundColor: colors.primarySoft, marginBottom: spacing.lg },
        ]}
      >
        <Svg width={56} height={56} viewBox="0 0 56 56" fill="none">
          <Rect
            x={10}
            y={14}
            width={36}
            height={28}
            rx={8}
            stroke={colors.primary}
            strokeWidth={2.5}
          />
          <Circle cx={37} cy={28} r={3.5} fill={colors.primary} />
          <Path
            d="M16 14V11C16 9.34315 17.3431 8 19 8H35C36.6569 8 38 9.34315 38 11V14"
            stroke={colors.primaryGradientEnd}
            strokeWidth={2.5}
            strokeLinecap="round"
          />
        </Svg>
      </View>

      <Text
        style={[
          typography.heading,
          { color: colors.text, textAlign: 'center' },
        ]}
      >
        {title}
      </Text>
      <Text
        style={[
          typography.body,
          {
            color: colors.muted,
            textAlign: 'center',
            marginTop: spacing.xs,
            maxWidth: 280,
          },
        ]}
      >
        {description}
      </Text>

      {actionLabel && onAction ? (
        <View style={{ marginTop: spacing.xl }}>
          <Button label={actionLabel} onPress={onAction} />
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
  illustration: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

