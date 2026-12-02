import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ProgressBar, ProgressRing } from '@/components/charts';
import { AmountText } from '@/components/money';
import { Card, IconBadge } from '@/components/ui';
import {
  BUCKET_LIMIT_THRESHOLD,
  BUCKET_WARNING_THRESHOLD,
} from '@/lib/constants';
import { AppIcon } from '@/lib/icons';
import { useAppTheme } from '@/theme';

interface BucketCardProps {
  name: string;
  icon: string;
  color: string;
  allocatedPaise: number;
  spentPaise: number;
  onPress?: () => void;
  compact?: boolean;
  tile?: boolean;
}

export function BucketCard({
  name,
  icon,
  color,
  allocatedPaise,
  spentPaise,
  onPress,
  compact = false,
  tile = false,
}: BucketCardProps) {
  const { colors, typography, spacing, radii } = useAppTheme();

  const remainingPaise = allocatedPaise - spentPaise;
  const usageRatio = allocatedPaise > 0 ? spentPaise / allocatedPaise : 0;
  const isOverspent = remainingPaise < 0;
  const isLimitReached =
    usageRatio >= BUCKET_LIMIT_THRESHOLD && allocatedPaise > 0;
  const isWarning =
    usageRatio >= BUCKET_WARNING_THRESHOLD &&
    !isLimitReached &&
    allocatedPaise > 0;

  const statusColor =
    isOverspent || isLimitReached
      ? colors.danger
      : isWarning
      ? colors.warning
      : color;

  if (tile) {
    const pctUsed = Math.round(usageRatio * 100);
    const trendColor = isOverspent || isLimitReached
      ? colors.danger
      : isWarning
      ? colors.warning
      : colors.success;

    return (
      <Card
        glass
        onPress={onPress}
        padded={false}
        style={styles.tileCard}
        accessibilityLabel={`${name} bucket, ${
          isOverspent ? 'overspent' : 'remaining'
        }`}
      >
        <View style={{ padding: spacing.lg }}>
          <View style={styles.tileTop}>
            <Text
              style={[
                typography.caption,
                { color: colors.muted, flex: 1, fontSize: 13 },
              ]}
              numberOfLines={1}
            >
              {name}
            </Text>
            <AppIcon name={icon} size={16} color={colors.muted} />
          </View>

          <AmountText
            amountPaise={remainingPaise}
            variant="title"
            splitDecimals
            color={isOverspent ? colors.danger : colors.text}
            style={{ marginTop: spacing.md, fontSize: 22 }}
          />

          <View style={[styles.tileFooter, { marginTop: spacing.xs }]}>
            <Text style={[typography.caption, { color: trendColor }]}>
              {isOverspent ? '↘ Overspent' : `↗ ${pctUsed}% used`}
            </Text>
          </View>
        </View>
      </Card>
    );
  }

  if (compact) {
    return (
      <Card
        glass
        onPress={onPress}
        padded={false}
        style={styles.compactCard}
        accessibilityLabel={`${name} bucket, ${
          isOverspent ? 'overspent' : 'remaining'
        }`}
      >
        <View style={{ padding: spacing.md }}>
          <View style={styles.compactTop}>
            <IconBadge icon={icon} color={color} size={34} />
            <ProgressRing
              progress={Math.min(1, usageRatio)}
              size={34}
              strokeWidth={4}
              color={statusColor}
            />
          </View>
          <Text
            style={[
              typography.caption,
              { color: colors.muted, marginTop: spacing.sm },
            ]}
            numberOfLines={1}
          >
            {name}
          </Text>
          <AmountText
            amountPaise={remainingPaise}
            variant="bodySemibold"
            color={isOverspent ? colors.danger : colors.text}
            compact
            style={{ marginTop: 2 }}
          />
        </View>
      </Card>
    );
  }

  return (
    <Card glass onPress={onPress} style={{ marginBottom: spacing.md }}>
      <View style={styles.rowBetween}>
        <View style={styles.rowLeft}>
          <IconBadge icon={icon} color={color} size={44} />
          <View style={{ marginLeft: spacing.md }}>
            <Text style={[typography.heading, { color: colors.text }]}>{name}</Text>
            <Text style={[typography.caption, { color: colors.muted, marginTop: 2 }]}>
              {Math.round(usageRatio * 100)}% used
            </Text>
          </View>
        </View>

        <View style={styles.rightCol}>
          <AmountText
            amountPaise={remainingPaise}
            variant="heading"
            splitDecimals
            color={isOverspent ? colors.danger : colors.text}
          />
          <Text style={[typography.caption, { color: colors.muted }]}>
            {isOverspent ? 'overspent' : 'left'}
          </Text>
        </View>
      </View>

      <ProgressBar
        progress={Math.min(1, usageRatio)}
        color={statusColor}
        style={{ marginTop: spacing.md }}
      />

      <View style={[styles.rowBetween, { marginTop: spacing.sm }]}>
        <Text style={[typography.caption, { color: colors.muted }]}>
          Spent:{' '}
          <AmountText
            amountPaise={spentPaise}
            variant="caption"
            color={colors.text}
          />
        </Text>
        <Text style={[typography.caption, { color: colors.muted }]}>
          Budget:{' '}
          <AmountText
            amountPaise={allocatedPaise}
            variant="caption"
            color={colors.text}
          />
        </Text>
      </View>

      {isWarning || isLimitReached || isOverspent ? (
        <View
          style={[
            styles.alertBanner,
            {
              marginTop: spacing.md,
              borderRadius: radii.chip,
              backgroundColor:
                isOverspent || isLimitReached ? colors.dangerSoft : colors.warningSoft,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs + 2,
            },
          ]}
        >
          <Text
            style={[
              typography.caption,
              {
                color:
                  isOverspent || isLimitReached ? colors.danger : colors.warning,
              },
            ]}
          >
            {isOverspent
              ? 'Overspent — consider moving money from another bucket'
              : isLimitReached
              ? 'Limit reached'
              : '80%+ of this bucket used'}
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  tileCard: {
    flex: 1,
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  tileFooter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  compactCard: {
    flex: 1,
  },
  compactTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  rightCol: {
    alignItems: 'flex-end',
  },
  alertBanner: {
    alignSelf: 'flex-start',
  },
});
