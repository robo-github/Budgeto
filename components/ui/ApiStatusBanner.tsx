import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ApiDataStatus, API_DISCLAIMER, formatUpdatedAgo } from '@/lib/api';
import { formatDisplayDate } from '@/lib/formatters';
import { useAppTheme } from '@/theme';

import { Card } from './Card';
import { Skeleton } from './Skeleton';

interface ApiStatusBannerProps {
  loading: boolean;
  status?: ApiDataStatus;
  fetchedAtIso?: string;
  headline?: string;
  subtitle?: string;
  onRefresh: () => void;
  disclaimer?: string;
}

export function ApiStatusBanner({
  loading,
  status,
  fetchedAtIso,
  headline,
  subtitle,
  onRefresh,
  disclaimer = API_DISCLAIMER,
}: ApiStatusBannerProps) {
  const { colors, typography, spacing, radii, minTouchTarget } = useAppTheme();

  if (loading) {
    return (
      <Card glass>
        <View style={{ gap: spacing.sm }}>
          <Skeleton height={16} width="58%" />
          <Skeleton height={14} width="82%" />
          <Skeleton height={12} width="45%" />
        </View>
      </Card>
    );
  }

  const isOffline = status === 'stale' || status === 'fallback';
  const asOfDateLabel = fetchedAtIso
    ? formatDisplayDate(fetchedAtIso.slice(0, 10))
    : undefined;
  const updatedLabel = fetchedAtIso
    ? `Updated ${formatUpdatedAgo(fetchedAtIso)}`
    : 'Offline';

  return (
    <Card glass>
      <View style={styles.topRow}>
        <View style={styles.chipRow}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: isOffline
                  ? colors.warningSoft
                  : colors.primarySoft,
                borderRadius: radii.pill,
                paddingHorizontal: 10,
                paddingVertical: 5,
              },
            ]}
          >
            {isOffline ? (
              <WifiOff size={12} color={colors.warning} />
            ) : (
              <View
                style={[styles.liveDot, { backgroundColor: colors.success }]}
              />
            )}
            <Text
              style={[
                typography.caption,
                {
                  color: isOffline ? colors.warning : colors.periwinkle,
                  marginLeft: 6,
                },
              ]}
            >
              {status === 'fallback'
                ? 'Offline • Default 6% estimate'
                : status === 'stale'
                ? `Offline • As of ${asOfDateLabel ?? 'cached'}`
                : `${updatedLabel}${asOfDateLabel ? ` • As of ${asOfDateLabel}` : ''}`}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={onRefresh}
          accessibilityRole="button"
          accessibilityLabel="Refresh live economic data"
          hitSlop={6}
          style={({ pressed }) => [
            styles.refreshBtn,
            {
              minWidth: minTouchTarget,
              minHeight: 36,
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              borderRadius: radii.pill,
              opacity: pressed ? 0.7 : 1,
            },
          ]}
        >
          <RefreshCw size={14} color={colors.text} />
        </Pressable>
      </View>

      {headline ? (
        <Text
          style={[
            typography.bodySemibold,
            { color: colors.text, marginTop: spacing.sm },
          ]}
        >
          {headline}
        </Text>
      ) : null}

      {subtitle ? (
        <Text
          style={[
            typography.caption,
            { color: colors.muted, marginTop: 3 },
          ]}
        >
          {subtitle}
        </Text>
      ) : null}

      <View style={[styles.disclaimerRow, { marginTop: spacing.sm }]}>
        <AlertCircle size={12} color={colors.muted} />
        <Text
          style={[
            typography.caption,
            { color: colors.muted, marginLeft: 5, fontSize: 11 },
          ]}
        >
          {disclaimer}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  chipRow: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  refreshBtn: {
    borderWidth: 1,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclaimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});

