import * as Haptics from 'expo-haptics';
import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { useAppTheme } from '@/theme';

interface ToggleRowProps {
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}

export function ToggleRow({
  title,
  subtitle,
  value,
  onValueChange,
  disabled = false,
}: ToggleRowProps) {
  const { colors, typography, spacing, minTouchTarget } = useAppTheme();

  return (
    <View style={[styles.row, { minHeight: minTouchTarget }]}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <Text style={[typography.bodyMedium, { color: colors.text }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[
              typography.caption,
              { color: colors.muted, marginTop: 2 },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={(next) => {
          void Haptics.selectionAsync();
          onValueChange(next);
        }}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor={colors.white}
        accessibilityLabel={title}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
});

