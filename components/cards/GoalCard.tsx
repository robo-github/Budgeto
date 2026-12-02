import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ProgressRing } from '@/components/charts';
import { AmountText } from '@/components/money';
import { Card } from '@/components/ui';
import { AppIcon } from '@/lib/icons';
import { useAppTheme } from '@/theme';

export type GoalTrackStatus = 'on_track' | 'behind' | 'ahead' | 'completed';

interface GoalCardProps {
  name: string;
  icon: string;
  savedPaise: number;
  targetPaise: number;
  status?: GoalTrackStatus;
  subtitle?: string;
  onPress?: () => void;
  width?: number;
}

const STATUS_META: Record<
  GoalTrackStatus,
  { label: string; tone: 'success' | 'warning' | 'primary' }
> = {
  on_track: { label: 'On track', tone: 'success' },
  ahead: { label: 'Ahead', tone: 'primary' },
  behind: { label: 'Behind', tone: 'warning' },
  completed: { label: 'Completed', tone: 'success' },
};

export function GoalCard({
  name,
  icon,
  savedPaise,
  targetPaise,
  status = 'on_track',
  subtitle,
  onPress,
  width,
}: GoalCardProps) {
  const { colors, typography, spacing, radii } = useAppTheme();

  const progress = targetPaise > 0 ? Math.min(1, savedPaise / targetPaise) : 0;
  const meta = STATUS_META[status];
  const badgeColor =
    meta.tone === 'success'
      ? colors.success
      : meta.tone === 'warning'
      ? colors.warning
      : colors.primary;
  const badgeBg =
    meta.tone === 'success'
      ? colors.successSoft
      : meta.tone === 'warning'
      ? colors.warningSoft
      : colors.primarySoft;

  return (
    <Card
      glass
      onPress={onPress}
      style={[width ? { width } : undefined]}
      accessibilityLabel={`${name} goal, ${Math.round(progress * 100)}% complete`}
    >
      <View style={styles.topRow}>
        <ProgressRing
          progress={progress}
          size={54}
          strokeWidth={5}
          color={badgeColor}
          centerContent={<AppIcon name={icon} size={20} color={badgeColor} />}
        />

        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: badgeBg,
              borderRadius: radii.pill,
              paddingHorizontal: spacing.sm + 2,
              paddingVertical: spacing.xs,
            },
          ]}
        >
          <Text style={[typography.caption, { color: badgeColor }]}>
            {meta.label}
          </Text>
        </View>
      </View>

      <Text
        style={[
          typography.bodySemibold,
          { color: colors.text, marginTop: spacing.md },
        ]}
        numberOfLines={1}
      >
        {name}
      </Text>

      <View style={[styles.amountsRow, { marginTop: spacing.xs }]}>
        <AmountText amountPaise={savedPaise} variant="bodySemibold" compact />
        <Text style={[typography.caption, { color: colors.muted }]}>
          {' '}
          of{' '}
          <AmountText
            amountPaise={targetPaise}
            variant="caption"
            color={colors.muted}
            compact
          />
        </Text>
      </View>

      {subtitle ? (
        <Text
          style={[
            typography.caption,
            { color: colors.muted, marginTop: 4, fontSize: 11 },
          ]}
          numberOfLines={1}
        >
          {subtitle}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  statusPill: {
    alignSelf: 'flex-start',
  },
  amountsRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
});

