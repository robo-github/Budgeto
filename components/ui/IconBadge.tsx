import React from 'react';
import { StyleSheet, View } from 'react-native';

import { AppIcon } from '@/lib/icons';

interface IconBadgeProps {
  icon: string;
  color: string;
  backgroundColor?: string;
  size?: number;
}

export function IconBadge({
  icon,
  color,
  backgroundColor,
  size = 44,
}: IconBadgeProps) {
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: size * 0.34,
          backgroundColor: backgroundColor ?? `${color}1A`,
        },
      ]}
    >
      <AppIcon name={icon} size={Math.round(size * 0.46)} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

