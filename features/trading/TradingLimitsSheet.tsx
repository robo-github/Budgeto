import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet, Button } from '@/components';
import { paiseToRupees, parseRupeeInputToPaise } from '@/lib/formatters';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

interface TradingLimitsSheetProps {
  visible: boolean;
  onClose: () => void;
  onSaved?: (msg: string) => void;
}

export function TradingLimitsSheet({
  visible,
  onClose,
  onSaved,
}: TradingLimitsSheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();
  const settings = useFinanceStore((s) => s.settings);
  const updateSettings = useFinanceStore((s) => s.updateSettings);

  const [capInput, setCapInput] = useState('');
  const [maxLossInput, setMaxLossInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setCapInput(String(Math.round(paiseToRupees(settings.monthlyTradingCapPaise))));
    setMaxLossInput(
      String(Math.round(paiseToRupees(settings.monthlyMaxLossPaise ?? 150_000)))
    );
  }, [visible, settings.monthlyTradingCapPaise, settings.monthlyMaxLossPaise]);

  const handleSave = async () => {
    const capP = parseRupeeInputToPaise(capInput);
    const lossP = maxLossInput.trim()
      ? parseRupeeInputToPaise(maxLossInput)
      : 0;
    if (capP === null || capP < 0 || lossP === null || lossP < 0) {
      setError('Enter valid non-negative rupee amounts');
      return;
    }

    await updateSettings({
      monthlyTradingCapPaise: capP,
      monthlyMaxLossPaise: lossP,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSaved?.('Trading guardrails updated');
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Trading Risk Guardrails"
      subtitle="Protect essentials with a monthly capital cap & stop-trading loss limit"
    >
      <View style={{ gap: spacing.md }}>
        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Monthly Trading Capital Cap (₹)
          </Text>
          <TextInput
            value={capInput}
            onChangeText={(t) => {
              setCapInput(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="numeric"
            placeholder="3000"
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              typography.bodyMedium,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: 6,
              },
            ]}
          />
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            Monthly Max Loss Limit (₹, triggers Stop Trading alert)
          </Text>
          <TextInput
            value={maxLossInput}
            onChangeText={(t) => {
              setMaxLossInput(t.replace(/[^0-9.]/g, ''));
              setError(null);
            }}
            keyboardType="numeric"
            placeholder="1500"
            placeholderTextColor={colors.muted}
            style={[
              styles.input,
              typography.bodyMedium,
              {
                color: colors.text,
                borderColor: colors.border,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: 6,
              },
            ]}
          />
        </View>

        {error ? (
          <Text style={[typography.caption, { color: colors.danger }]}>
            {error}
          </Text>
        ) : null}

        <Button label="Save Limits" onPress={() => void handleSave()} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
});

