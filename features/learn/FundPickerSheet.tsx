import AsyncStorage from '@react-native-async-storage/async-storage';
import { Search, Sparkles, WifiOff } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet, Chip, Skeleton } from '@/components';
import {
  MfSearchItem,
  PINNED_EXAMPLE_FUNDS,
  searchMutualFunds,
} from '@/lib/api';
import { useAppTheme } from '@/theme';

const RECENT_FUNDS_KEY = 'budgeto.recentFundSearches.v1';

interface FundPickerSheetProps {
  visible: boolean;
  selectedCode: number;
  onClose: () => void;
  onSelectFund: (fund: MfSearchItem) => void;
}

export function FundPickerSheet({
  visible,
  selectedCode,
  onClose,
  onSelectFund,
}: FundPickerSheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<MfSearchItem[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [recentFunds, setRecentFunds] = useState<MfSearchItem[]>([]);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    void AsyncStorage.getItem(RECENT_FUNDS_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as MfSearchItem[];
        if (Array.isArray(parsed)) setRecentFunds(parsed.slice(0, 5));
      })
      .catch(() => {
        // Ignore storage read failure
      });
    return () => {
      active = false;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const clean = query.trim();
    if (clean.length < 2) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      setSearchError(null);
      void searchMutualFunds(clean).then((res) => {
        if (cancelled) return;
        setSearching(false);
        if (res.ok) {
          setResults(res.items);
        } else {
          setSearchError(
            'Unable to search online right now. Select from Examples for learning below.'
          );
          setResults([]);
        }
      });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, visible]);

  const pickFund = async (fund: MfSearchItem) => {
    const nextRecent = [
      fund,
      ...recentFunds.filter((r) => r.schemeCode !== fund.schemeCode),
    ].slice(0, 5);
    setRecentFunds(nextRecent);
    try {
      await AsyncStorage.setItem(RECENT_FUNDS_KEY, JSON.stringify(nextRecent));
    } catch {
      // Ignore storage error
    }
    onSelectFund(fund);
    onClose();
  };

  const showSearchResults = query.trim().length >= 2;

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Pick a Mutual Fund"
      subtitle="Educational backtesting only — never buy/sell advice"
    >
      <View style={{ gap: spacing.md }}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              borderRadius: radii.chip,
            },
          ]}
        >
          <Search size={16} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={(t) => {
              setQuery(t);
              if (t.trim().length < 2) {
                setResults([]);
                setSearchError(null);
                setSearching(false);
              }
            }}
            placeholder="Search mutual fund (e.g. Nifty 50, Flexi Cap)"
            placeholderTextColor={colors.muted}
            style={[
              typography.bodyMedium,
              { flex: 1, color: colors.text, marginLeft: 8 },
            ]}
          />
        </View>

        {showSearchResults ? (
          searching ? (
            <View style={{ gap: spacing.sm }}>
              <Skeleton height={44} />
              <Skeleton height={44} />
              <Skeleton height={44} />
            </View>
          ) : searchError ? (
            <View
              style={[
                styles.offlineRow,
                {
                  backgroundColor: colors.warningSoft,
                  borderRadius: radii.chip,
                  padding: spacing.md,
                },
              ]}
            >
              <WifiOff size={16} color={colors.warning} />
              <Text
                style={[
                  typography.caption,
                  { color: colors.warning, marginLeft: 8, flex: 1 },
                ]}
              >
                {searchError}
              </Text>
            </View>
          ) : results.length > 0 ? (
            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.muted }]}>
                Search Results
              </Text>
              {results.map((fund) => {
                const isSelected = fund.schemeCode === selectedCode;
                return (
                  <Pressable
                    key={fund.schemeCode}
                    onPress={() => void pickFund(fund)}
                    style={[
                      styles.fundRow,
                      {
                        borderRadius: radii.chip,
                        borderColor: isSelected
                          ? colors.primary
                          : colors.border,
                        backgroundColor: isSelected
                          ? colors.primarySoft
                          : colors.surfaceElevated,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.bodyMedium,
                        { color: colors.text, flex: 1 },
                      ]}
                      numberOfLines={2}
                    >
                      {fund.schemeName}
                    </Text>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.muted, marginLeft: 8 },
                      ]}
                    >
                      #{fund.schemeCode}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Text style={[typography.body, { color: colors.muted }]}>
              No matching funds found for &ldquo;{query}&rdquo;.
            </Text>
          )
        ) : null}

        {recentFunds.length > 0 && !showSearchResults ? (
          <View style={{ gap: spacing.xs }}>
            <Text style={[typography.caption, { color: colors.muted }]}>
              Recent Searches
            </Text>
            <View style={styles.chipWrap}>
              {recentFunds.map((f) => (
                <Chip
                  key={f.schemeCode}
                  label={f.schemeName.split('-')[0]?.trim() ?? f.schemeName}
                  selected={f.schemeCode === selectedCode}
                  onPress={() => void pickFund(f)}
                />
              ))}
            </View>
          </View>
        ) : null}

        <View style={{ gap: spacing.xs }}>
          <View style={styles.labelRow}>
            <Sparkles size={14} color={colors.periwinkle} />
            <Text
              style={[
                typography.caption,
                { color: colors.periwinkle, marginLeft: 6 },
              ]}
            >
              Examples for learning
            </Text>
          </View>

          {PINNED_EXAMPLE_FUNDS.map((fund) => {
            const isSelected = fund.schemeCode === selectedCode;
            return (
              <Pressable
                key={fund.schemeCode}
                onPress={() =>
                  void pickFund({
                    schemeCode: fund.schemeCode,
                    schemeName: fund.schemeName,
                  })
                }
                style={[
                  styles.fundRow,
                  {
                    borderRadius: radii.chip,
                    borderColor: isSelected ? colors.primary : colors.border,
                    backgroundColor: isSelected
                      ? colors.primarySoft
                      : colors.surfaceElevated,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[typography.bodySemibold, { color: colors.text }]}>
                    {fund.schemeName}
                  </Text>
                  <Text style={[typography.caption, { color: colors.muted }]}>
                    {fund.categoryLabel} • Example scheme #{fund.schemeCode}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  offlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  fundRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});

