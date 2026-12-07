import * as Haptics from 'expo-haptics';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Link2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet, Button, Card, ToggleRow } from '@/components';
import {
  extractNotionDatabaseId,
  pullTradesFromNotion,
  pushTradeToNotion,
  verifyNotionDatabase,
} from '@/lib/api';
import {
  setStoredNotionConfig,
  StoredNotionConfig,
} from '@/lib/auth/sessionStorage';
import { useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

interface NotionJournalSheetProps {
  visible: boolean;
  onClose: () => void;
  storedConfig: StoredNotionConfig | null;
  onConfigChanged: (config: StoredNotionConfig | null) => void;
  onSynced?: (message: string) => void;
}

export function NotionJournalSheet({
  visible,
  onClose,
  storedConfig,
  onConfigChanged,
  onSynced,
}: NotionJournalSheetProps) {
  const { colors, typography, spacing, radii } = useAppTheme();
  const trades = useFinanceStore((s) => s.trades);
  const upsertTrade = useFinanceStore((s) => s.upsertTrade);

  const [token, setToken] = useState(storedConfig?.token ?? '');
  const [databaseInput, setDatabaseInput] = useState(
    storedConfig?.databaseId ?? ''
  );
  const [autoSync, setAutoSync] = useState(storedConfig?.autoSync ?? true);
  const [showToken, setShowToken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [detectedTitle, setDetectedTitle] = useState<string | null>(
    storedConfig?.databaseTitle ?? null
  );
  const [detectedColumns, setDetectedColumns] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setToken(storedConfig?.token ?? '');
    setDatabaseInput(storedConfig?.databaseId ?? '');
    setAutoSync(storedConfig?.autoSync ?? true);
    setDetectedTitle(storedConfig?.databaseTitle ?? null);
    setDetectedColumns([]);
    setShowToken(false);
    setError(null);
    setStatusNote(null);
  }, [visible, storedConfig]);

  const handleVerifyAndSave = async (): Promise<StoredNotionConfig | null> => {
    const cleanToken = token.trim();
    const dbId = extractNotionDatabaseId(databaseInput);
    if (!cleanToken) {
      setError('Enter your Notion Internal Integration Token');
      return null;
    }
    if (!dbId) {
      setError(
        'Enter a valid Notion Database ID (32 characters) or Notion database URL'
      );
      return null;
    }

    setBusy(true);
    setError(null);
    setStatusNote(null);
    try {
      const res = await verifyNotionDatabase({
        token: cleanToken,
        databaseIdOrUrl: dbId,
      });
      if (!res.ok) {
        setError(res.error);
        return null;
      }

      const nextConfig: StoredNotionConfig = {
        token: cleanToken,
        databaseId: res.data.databaseId,
        databaseTitle: res.data.title,
        autoSync,
      };
      await setStoredNotionConfig(nextConfig);
      onConfigChanged(nextConfig);
      setDatabaseInput(res.data.databaseId);
      setDetectedTitle(res.data.title);
      setDetectedColumns(Object.keys(res.data.properties));
      setStatusNote(`Connected to "${res.data.title}"`);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return nextConfig;
    } finally {
      setBusy(false);
    }
  };

  const handlePullTrades = async () => {
    const verified = await handleVerifyAndSave();
    if (!verified) return;

    setBusy(true);
    setError(null);
    try {
      const pullRes = await pullTradesFromNotion({
        token: verified.token,
        databaseIdOrUrl: verified.databaseId,
      });
      if (!pullRes.ok) {
        setError(pullRes.error);
        return;
      }

      for (const trade of pullRes.data.trades) {
        await upsertTrade(trade);
      }

      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const count = pullRes.data.trades.length;
      const msg =
        count > 0
          ? `Synced ${count} trade${count === 1 ? '' : 's'} from Notion`
          : 'Connected, but no rows with a Symbol/Title were found in your database';
      setStatusNote(msg);
      onSynced?.(msg);
    } finally {
      setBusy(false);
    }
  };

  const handlePushLocalTrades = async () => {
    const verified = await handleVerifyAndSave();
    if (!verified) return;

    const unsynced = trades.filter((t) => !t.id.startsWith('notion-'));
    if (unsynced.length === 0) {
      setStatusNote('All local trades are already from Notion or synced');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const schemaRes = await verifyNotionDatabase({
        token: verified.token,
        databaseIdOrUrl: verified.databaseId,
      });
      if (!schemaRes.ok) {
        setError(schemaRes.error);
        return;
      }

      let pushed = 0;
      for (const trade of unsynced.slice(0, 20)) {
        const pushRes = await pushTradeToNotion({
          token: verified.token,
          databaseIdOrUrl: verified.databaseId,
          trade,
          databaseSchema: schemaRes.data.properties,
        });
        if (pushRes.ok) {
          pushed += 1;
          await upsertTrade({
            ...trade,
            id: `notion-${pushRes.data.notionPageId.replace(/-/g, '')}`,
          });
        }
      }

      const msg =
        pushed > 0
          ? `Pushed ${pushed} local trade${pushed === 1 ? '' : 's'} to Notion`
          : 'Could not push trades — check column permissions on your database';
      setStatusNote(msg);
      if (pushed > 0) {
        onSynced?.(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    await setStoredNotionConfig(null);
    onConfigChanged(null);
    setToken('');
    setDatabaseInput('');
    setDetectedTitle(null);
    setDetectedColumns([]);
    setStatusNote(null);
    setError(null);
    onSynced?.('Disconnected Notion Trade Journal');
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Notion Trade Journal"
      subtitle="Connect your Notion internal integration token & database ID securely on this device"
      maxHeightPercent={92}
    >
      <View style={{ gap: spacing.md }}>
        {detectedTitle ? (
          <Card
            tinted
            style={{
              borderColor: colors.success,
              borderWidth: 1,
            }}
          >
            <View style={styles.rowCenter}>
              <CheckCircle2 size={18} color={colors.success} />
              <Text
                style={[
                  typography.bodySemibold,
                  { color: colors.text, marginLeft: 8, flex: 1 },
                ]}
              >
                Linked: {detectedTitle}
              </Text>
            </View>
            {detectedColumns.length > 0 ? (
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 4 },
                ]}
              >
                Columns: {detectedColumns.slice(0, 8).join(', ')}
                {detectedColumns.length > 8 ? '…' : ''}
              </Text>
            ) : null}
          </Card>
        ) : (
          <Card tinted>
            <Text style={[typography.caption, { color: colors.muted }]}>
              1. Create an Internal Integration in Notion & copy its Secret
              Token.{'\n'}
              2. Open your Trade Journal database → ⋯ → Connections → add your
              integration.{'\n'}
              3. Paste your Database ID (32 chars) or Database URL below.
            </Text>
          </Card>
        )}

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            NOTION INTERNAL INTEGRATION TOKEN
          </Text>
          <View
            style={[
              styles.tokenInputWrap,
              {
                borderColor: colors.border,
                backgroundColor: colors.surfaceElevated,
                borderRadius: radii.chip,
                marginTop: 6,
              },
            ]}
          >
            <TextInput
              value={token}
              onChangeText={(t) => {
                setToken(t);
                setError(null);
              }}
              secureTextEntry={!showToken}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="ntn_... or secret_..."
              placeholderTextColor={colors.muted}
              style={[
                styles.tokenInput,
                typography.bodyMedium,
                { color: colors.text },
              ]}
            />
            <Pressable
              onPress={() => setShowToken((prev) => !prev)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={showToken ? 'Hide token' : 'Show token'}
              style={{ padding: 8 }}
            >
              {showToken ? (
                <EyeOff size={18} color={colors.muted} />
              ) : (
                <Eye size={18} color={colors.muted} />
              )}
            </Pressable>
          </View>
        </View>

        <View>
          <Text style={[typography.caption, { color: colors.muted }]}>
            NOTION DATABASE ID OR LINK
          </Text>
          <TextInput
            value={databaseInput}
            onChangeText={(t) => {
              setDatabaseInput(t);
              setError(null);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Paste 32-char Database ID or notion.so link"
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

        <ToggleRow
          title="Auto-sync new Budgeto trades to Notion"
          subtitle="Automatically creates a Notion row when you log a trade"
          value={autoSync}
          onValueChange={(next) => {
            setAutoSync(next);
            if (storedConfig) {
              const updated: StoredNotionConfig = {
                ...storedConfig,
                autoSync: next,
              };
              void setStoredNotionConfig(updated);
              onConfigChanged(updated);
            }
          }}
        />

        {error ? (
          <Text style={[typography.caption, { color: colors.danger }]}>
            {error}
          </Text>
        ) : null}

        {statusNote ? (
          <Text style={[typography.caption, { color: colors.success }]}>
            {statusNote}
          </Text>
        ) : null}

        <Button
          label="Save & Test Connection"
          loading={busy}
          leftIcon={<Link2 size={16} color={colors.white} />}
          onPress={() => void handleVerifyAndSave()}
        />

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            label="Pull from Notion"
            variant="secondary"
            loading={busy}
            leftIcon={<RefreshCw size={15} color={colors.primary} />}
            onPress={() => void handlePullTrades()}
            style={{ flex: 1 }}
          />
          <Button
            label="Push Local"
            variant="secondary"
            loading={busy}
            leftIcon={<Upload size={15} color={colors.primary} />}
            onPress={() => void handlePushLocalTrades()}
            style={{ flex: 1 }}
          />
        </View>

        {storedConfig ? (
          <Button
            label="Disconnect Notion"
            variant="ghost"
            leftIcon={<Trash2 size={16} color={colors.danger} />}
            onPress={() => void handleDisconnect()}
          />
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  tokenInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 6,
  },
  tokenInput: {
    flex: 1,
    paddingVertical: 11,
  },
});
