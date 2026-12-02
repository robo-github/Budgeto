import { Coins, RefreshCw, TrendingUp } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Skeleton } from '@/components';
import {
  fetchBackendIndices,
  fetchBackendMetals,
  IndicesQuoteResponse,
  MetalsQuoteResponse,
} from '@/lib/api';
import { useAuthStore } from '@/store';
import { useAppTheme } from '@/theme';

export function MarketProxyCard() {
  const { colors, typography, spacing, radii } = useAppTheme();
  const apiBaseUrl = useAuthStore((s) => s.apiBaseUrl);

  const [loading, setLoading] = useState(Boolean(apiBaseUrl));
  const [metals, setMetals] = useState<MetalsQuoteResponse | null>(null);
  const [indices, setIndices] = useState<IndicesQuoteResponse | null>(null);

  useEffect(() => {
    if (!apiBaseUrl) {
      return;
    }
    let active = true;
    void Promise.all([
      fetchBackendMetals(apiBaseUrl),
      fetchBackendIndices(apiBaseUrl),
    ]).then(([mRes, iRes]) => {
      if (!active) return;
      if (mRes.ok) setMetals(mRes.data);
      if (iRes.ok) setIndices(iRes.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [apiBaseUrl]);

  const handleRefresh = useCallback(async () => {
    if (!apiBaseUrl) return;
    setLoading(true);
    const [mRes, iRes] = await Promise.all([
      fetchBackendMetals(apiBaseUrl),
      fetchBackendIndices(apiBaseUrl),
    ]);
    if (mRes.ok) setMetals(mRes.data);
    if (iRes.ok) setIndices(iRes.data);
    setLoading(false);
  }, [apiBaseUrl]);

  if (!apiBaseUrl) {
    return null;
  }

  return (
    <Card glass>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Coins size={18} color={colors.warning} />
          <Text
            style={[typography.heading, { color: colors.text, marginLeft: 8 }]}
          >
            Gold, Silver & Indices (Proxy)
          </Text>
        </View>
        <Pressable
          onPress={() => void handleRefresh()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Refresh Phase 2 market quotes"
        >
          <RefreshCw size={16} color={colors.muted} />
        </Pressable>
      </View>

      {loading ? (
        <View style={{ marginTop: spacing.md, gap: spacing.xs }}>
          <Skeleton height={18} width="65%" />
          <Skeleton height={18} width="80%" />
        </View>
      ) : (
        <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
          {metals?.status === 'live' ? (
            <View style={styles.metricsRow}>
              <View style={[styles.box, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderRadius: radii.chip }]}>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Gold 24K (10g)
                </Text>
                <Text style={[typography.heading, { color: colors.warning, marginTop: 2 }]}>
                  ₹{metals.gold24kPer10gInr?.toLocaleString('en-IN') ?? '—'}
                </Text>
              </View>
              <View style={[styles.box, { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderRadius: radii.chip }]}>
                <Text style={[typography.caption, { color: colors.muted }]}>
                  Silver (1kg)
                </Text>
                <Text style={[typography.heading, { color: colors.periwinkle, marginTop: 2 }]}>
                  ₹{metals.silverPerKgInr?.toLocaleString('en-IN') ?? '—'}
                </Text>
              </View>
            </View>
          ) : (
            <Text style={[typography.caption, { color: colors.muted }]}>
              {metals?.message ??
                'Gold & Silver quotes appear automatically once METALPRICE_API_KEY is added to server/.env.'}
            </Text>
          )}

          {indices?.status === 'live' && indices.items.length > 0 ? (
            <View style={{ marginTop: 6, gap: 6 }}>
              {indices.items.map((item) => {
                const up = item.change >= 0;
                return (
                  <View key={item.symbol} style={styles.indexRow}>
                    <View style={styles.titleRow}>
                      <TrendingUp
                        size={14}
                        color={up ? colors.success : colors.danger}
                      />
                      <Text
                        style={[
                          typography.bodyMedium,
                          { color: colors.text, marginLeft: 6 },
                        ]}
                      >
                        {item.symbol}
                      </Text>
                    </View>
                    <Text style={[typography.bodySemibold, { color: colors.text }]}>
                      {item.price.toLocaleString('en-IN')}{' '}
                      <Text
                        style={{
                          color: up ? colors.success : colors.danger,
                          fontSize: 12,
                        }}
                      >
                        ({up ? '+' : ''}
                        {item.percentChange.toFixed(2)}%)
                      </Text>
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : (
            <Text style={[typography.caption, { color: colors.muted }]}>
              {indices?.message ??
                'Nifty/Sensex & watchlist quotes appear once TWELVEDATA_API_KEY is added to server/.env.'}
            </Text>
          )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  box: {
    flex: 1,
    borderWidth: 1,
    padding: 12,
  },
  indexRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
