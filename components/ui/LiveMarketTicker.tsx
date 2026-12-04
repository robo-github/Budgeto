import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { RefreshCw } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  buildMarketTickerItems,
  fetchBackendIndices,
  fetchBackendMetals,
  IndicesQuoteResponse,
  MetalsQuoteResponse,
} from '@/lib/api';
import { useAuthStore } from '@/store';
import { useAppTheme } from '@/theme';

const REFRESH_INTERVAL_MS = 60_000;
const SCROLL_PX_PER_SEC = 42;

export interface LiveMarketTickerProps {
  compactMargin?: boolean;
}

/** Smooth continuous top-of-app market ticker for live Metals & Twelve Data quotes. */
export function LiveMarketTicker({ compactMargin = false }: LiveMarketTickerProps) {
  const router = useRouter();
  const { colors, typography } = useAppTheme();
  const apiBaseUrl = useAuthStore((s) => s.apiBaseUrl);

  const [metals, setMetals] = useState<MetalsQuoteResponse | null>(null);
  const [indices, setIndices] = useState<IndicesQuoteResponse | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [hadFetchFailure, setHadFetchFailure] = useState(false);
  const [segmentWidth, setSegmentWidth] = useState(0);

  const [scrollX] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(1));

  const fetchQuotes = useCallback(async (baseUrl: string) => {
    const [mRes, iRes] = await Promise.all([
      fetchBackendMetals(baseUrl),
      fetchBackendIndices(baseUrl),
    ]);
    if (mRes.ok) setMetals(mRes.data);
    if (iRes.ok) setIndices(iRes.data);
    setHadFetchFailure(!mRes.ok && !iRes.ok);
  }, []);

  const refreshQuotes = useCallback(async () => {
    if (!apiBaseUrl) return;
    setRefreshing(true);
    try {
      await fetchQuotes(apiBaseUrl);
    } finally {
      setRefreshing(false);
    }
  }, [apiBaseUrl, fetchQuotes]);

  useEffect(() => {
    if (!apiBaseUrl) return;
    let active = true;
    const pull = async () => {
      const [mRes, iRes] = await Promise.all([
        fetchBackendMetals(apiBaseUrl),
        fetchBackendIndices(apiBaseUrl),
      ]);
      if (!active) return;
      if (mRes.ok) setMetals(mRes.data);
      if (iRes.ok) setIndices(iRes.data);
      setHadFetchFailure(!mRes.ok && !iRes.ok);
    };
    void pull();
    const timer = setInterval(() => {
      void pull();
    }, REFRESH_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [apiBaseUrl]);

  const items = useMemo(
    () => buildMarketTickerItems(metals, indices),
    [metals, indices]
  );

  // Subtle status dot pulse while live quotes are active
  useEffect(() => {
    if (items.length === 0) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.35,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [items.length, pulse]);

  // Continuous horizontal marquee scroll loop
  useEffect(() => {
    if (segmentWidth <= 0) return;
    scrollX.setValue(0);
    const duration = Math.max(
      Math.round((segmentWidth / SCROLL_PX_PER_SEC) * 1000),
      8_000
    );
    const loop = Animated.loop(
      Animated.timing(scrollX, {
        toValue: -segmentWidth,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [segmentWidth, items.length, scrollX]);

  const handleSegmentLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== segmentWidth) {
      setSegmentWidth(w);
    }
  }, [segmentWidth]);

  const handlePress = useCallback(() => {
    void Haptics.selectionAsync();
    if (!apiBaseUrl || (items.length === 0 && hadFetchFailure)) {
      router.push('/account');
      return;
    }
    void refreshQuotes();
  }, [apiBaseUrl, hadFetchFailure, items.length, refreshQuotes, router]);

  const isLive = items.length > 0;
  const fallbackText = !apiBaseUrl
    ? 'Tap to set Server URL in Cloud & Auth for live Gold, Silver & Market quotes'
    : hadFetchFailure
      ? `Market server offline (${apiBaseUrl}) • Tap to check Server URL`
      : 'Loading live Gold, Silver & India Market quotes...';

  const renderSegment = (keyPrefix: string, measure: boolean) => (
    <View
      key={keyPrefix}
      onLayout={measure ? handleSegmentLayout : undefined}
      style={styles.segment}
    >
      {isLive ? (
        items.map((item) => {
          const deltaColor =
            item.tone === 'up'
              ? colors.success
              : item.tone === 'down'
                ? colors.danger
                : colors.periwinkle;
          const priceColor =
            item.tone === 'gold' ? colors.warning : colors.white;

          return (
            <View key={`${keyPrefix}-${item.id}`} style={styles.tickerItem}>
              <Text style={[typography.caption, styles.symbolText]}>
                {item.label}
              </Text>
              <Text
                style={[
                  typography.caption,
                  styles.priceText,
                  { color: priceColor },
                ]}
              >
                {item.priceText}
              </Text>
              {item.deltaText ? (
                <Text
                  style={[
                    typography.caption,
                    styles.deltaText,
                    { color: deltaColor },
                  ]}
                >
                  {item.deltaText}
                </Text>
              ) : null}
              <Text style={styles.dotSeparator}>•</Text>
            </View>
          );
        })
      ) : (
        <View style={styles.tickerItem}>
          <Text style={[typography.caption, { color: colors.periwinkle }]}>
            {fallbackText}
          </Text>
          <Text style={styles.dotSeparator}>•</Text>
        </View>
      )}
    </View>
  );

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={
        isLive
          ? 'Live market ticker. Tap to refresh quotes.'
          : 'Market ticker status. Tap to configure backend server.'
      }
      style={[
        styles.bar,
        compactMargin ? styles.barCompact : undefined,
        {
          borderColor: 'rgba(151, 178, 255, 0.2)',
          backgroundColor: 'rgba(6, 9, 22, 0.72)',
        },
      ]}
    >
      <View style={styles.liveBadge}>
        <Animated.View
          style={[
            styles.liveDot,
            {
              backgroundColor: isLive ? colors.success : colors.warning,
              opacity: isLive ? pulse : 1,
            },
          ]}
        />
        <Text style={[typography.caption, styles.liveLabel]}>
          {isLive ? 'LIVE' : 'MKT'}
        </Text>
      </View>

      <View style={styles.marqueeViewport}>
        <Animated.View
          style={[
            styles.marqueeTrack,
            segmentWidth > 0
              ? { transform: [{ translateX: scrollX }] }
              : undefined,
          ]}
        >
          {renderSegment('seg-a', true)}
          {segmentWidth > 0 ? renderSegment('seg-b', false) : null}
        </Animated.View>
      </View>

      <View style={styles.refreshChip}>
        <RefreshCw
          size={12}
          color={refreshing ? colors.periwinkle : 'rgba(255,255,255,0.6)'}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    marginTop: 10,
  },
  barCompact: {
    marginTop: 0,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    height: '100%',
    backgroundColor: 'rgba(19, 27, 58, 0.92)',
    borderRightWidth: 1,
    borderRightColor: 'rgba(151, 178, 255, 0.16)',
    gap: 5,
    zIndex: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveLabel: {
    color: '#FFFFFF',
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  marqueeViewport: {
    flex: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  marqueeTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    ...(Platform.OS === 'web' ? { width: 'max-content' as never } : {}),
  },
  segment: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 6,
  },
  symbolText: {
    color: 'rgba(211, 224, 255, 0.78)',
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  priceText: {
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  deltaText: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dotSeparator: {
    color: 'rgba(151, 178, 255, 0.35)',
    fontSize: 12,
    marginLeft: 4,
  },
  refreshChip: {
    paddingHorizontal: 9,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(19, 27, 58, 0.65)',
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(151, 178, 255, 0.12)',
    zIndex: 2,
  },
});
