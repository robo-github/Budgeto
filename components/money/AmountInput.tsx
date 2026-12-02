import * as Haptics from 'expo-haptics';
import { Delete } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  formatIndianIntegerString,
  parseRupeeInputToPaise,
} from '@/lib/formatters';
import { useAppTheme } from '@/theme';

interface AmountInputProps {
  /** Raw rupee string managed by parent (e.g. "15000" or "1500.50") */
  value: string;
  onChangeValue: (next: string) => void;
  error?: string;
  label?: string;
  quickAmountsRupees?: number[];
  maxDigits?: number;
}

const KEYPAD_ROWS: readonly (readonly string[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'BACK'],
];

export function AmountInput({
  value,
  onChangeValue,
  error,
  label = 'Enter amount',
  quickAmountsRupees,
  maxDigits = 9,
}: AmountInputProps) {
  const { colors, typography, tabularNums, radii, spacing, minTouchTarget } =
    useAppTheme();

  const formattedDisplay = useMemo(() => {
    if (!value) return '0';
    const [whole = '0', dec] = value.split('.');
    const formattedWhole = formatIndianIntegerString(whole || '0');
    if (value.includes('.')) {
      return `${formattedWhole}.${dec ?? ''}`;
    }
    return formattedWhole;
  }, [value]);

  const handleKeyPress = (key: string) => {
    void Haptics.selectionAsync();

    if (key === 'BACK') {
      onChangeValue(value.slice(0, -1));
      return;
    }

    if (key === '.') {
      if (value.includes('.')) return;
      onChangeValue(value ? `${value}.` : '0.');
      return;
    }

    // Enforce max 2 decimals
    if (value.includes('.')) {
      const [, dec = ''] = value.split('.');
      if (dec.length >= 2) return;
      onChangeValue(`${value}${key}`);
      return;
    }

    // Prevent leading zeros like "00"
    if (value === '0') {
      onChangeValue(key);
      return;
    }

    if (value.length >= maxDigits) return;
    onChangeValue(`${value}${key}`);
  };

  const handleLongPressBackspace = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onChangeValue('');
  };

  const paisePreview = parseRupeeInputToPaise(value, { allowZero: true }) ?? 0;

  return (
    <View style={styles.container}>
      {label ? (
        <Text
          style={[
            typography.caption,
            { color: colors.muted, textAlign: 'center', marginBottom: spacing.xs },
          ]}
        >
          {label}
        </Text>
      ) : null}

      <View
        style={[
          styles.displayBox,
          {
            backgroundColor: colors.surfaceElevated,
            borderRadius: radii.card,
            borderColor: error ? colors.danger : colors.border,
            borderWidth: 1,
            paddingVertical: spacing.lg,
            paddingHorizontal: spacing.xl,
          },
        ]}
        accessibilityLabel={`Amount ${paisePreview / 100} rupees`}
      >
        <Text
          style={[
            typography.display,
            tabularNums,
            {
              color: value ? colors.text : colors.muted,
              textAlign: 'center',
            },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          ₹{formattedDisplay}
        </Text>
      </View>

      {error ? (
        <Text
          style={[
            typography.caption,
            { color: colors.danger, textAlign: 'center', marginTop: spacing.xs },
          ]}
          accessibilityLiveRegion="polite"
        >
          {error}
        </Text>
      ) : null}

      {quickAmountsRupees && quickAmountsRupees.length > 0 ? (
        <View style={[styles.quickRow, { marginTop: spacing.md }]}>
          {quickAmountsRupees.map((amt) => (
            <Pressable
              key={amt}
              onPress={() => {
                void Haptics.selectionAsync();
                onChangeValue(String(amt));
              }}
              accessibilityRole="button"
              accessibilityLabel={`Set amount ${amt} rupees`}
              style={({ pressed }) => [
                styles.quickChip,
                {
                  minHeight: minTouchTarget - 6,
                  borderRadius: radii.pill,
                  backgroundColor: colors.primarySoft,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Text style={[typography.caption, { color: colors.primary }]}>
                +₹{formatIndianIntegerString(String(amt))}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={[styles.keypad, { marginTop: spacing.md }]}>
        {KEYPAD_ROWS.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.keypadRow}>
            {row.map((key) => {
              const isBack = key === 'BACK';
              return (
                <Pressable
                  key={key}
                  onPress={() => handleKeyPress(key)}
                  onLongPress={isBack ? handleLongPressBackspace : undefined}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isBack ? 'Backspace' : key === '.' ? 'Decimal point' : key
                  }
                  style={({ pressed }) => [
                    styles.keyButton,
                    {
                      minHeight: Math.max(52, minTouchTarget),
                      borderRadius: radii.button,
                      backgroundColor: pressed
                        ? colors.surfaceElevated
                        : 'transparent',
                    },
                  ]}
                >
                  {isBack ? (
                    <Delete size={22} color={colors.text} />
                  ) : (
                    <Text
                      style={[
                        typography.title,
                        tabularNums,
                        { color: colors.text },
                      ]}
                    >
                      {key}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  displayBox: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  keypad: {
    gap: 6,
  },
  keypadRow: {
    flexDirection: 'row',
    gap: 8,
  },
  keyButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

