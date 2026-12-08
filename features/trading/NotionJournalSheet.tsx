import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import {
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Link2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { BottomSheet, Button, Card, Chip, ToggleRow } from '@/components';
import {
  connectNotionJournal,
  diffNotionSyncedTrades,
  disconnectNotionJournal,
  extractNotionDatabaseId,
  NotionJournalStatus,
  pullTradesFromNotionBackend,
  pushTradesToNotionBackend,
  selectNotionDataSource,
  updateNotionPreferences,
} from '@/lib/api';
import { useAuthStore, useFinanceStore } from '@/store';
import { useAppTheme } from '@/theme';

interface NotionJournalSheetProps {
  visible: boolean;
  onClose: () => void;
  notionStatus: NotionJournalStatus | null;
  onStatusChanged: (next: NotionJournalStatus | null) => void;
  onSynced?: (message: string) => void;
}

export function NotionJournalSheet({
  visible,
  onClose,
  notionStatus,
  onStatusChanged,
  onSynced,
}: NotionJournalSheetProps) {
  const router = useRouter();
  const { colors, typography, spacing, radii } = useAppTheme();

  const authToken = useAuthStore((s) => s.token);
  const apiBaseUrl = useAuthStore((s) => s.apiBaseUrl);
  const trades = useFinanceStore((s) => s.trades);
  const upsertTrades = useFinanceStore((s) => s.upsertTrades);
  const deleteTrades = useFinanceStore((s) => s.deleteTrades);

  const [tokenInput, setTokenInput] = useState('');
  const [databaseInput, setDatabaseInput] = useState(
    notionStatus?.databaseId ?? ''
  );
  const [selectedDsId, setSelectedDsId] = useState<string>(
    notionStatus?.dataSourceId ?? ''
  );
  const [autoSync, setAutoSync] = useState(notionStatus?.autoSync ?? true);
  const [showToken, setShowToken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setTokenInput('');
    setShowToken(false);
    setError(null);
    setStatusNote(null);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    setDatabaseInput(notionStatus?.databaseId ?? '');
    setSelectedDsId(notionStatus?.dataSourceId ?? '');
    setAutoSync(notionStatus?.autoSync ?? true);
  }, [visible, notionStatus]);

  const dataSources = notionStatus?.dataSources ?? [];
  const needsDataSourcePick = Boolean(
    notionStatus &&
      (notionStatus.requiresSelection || dataSources.length > 1)
  );

  const syncTradesFromConnectedNotion = async (
    prefixNote?: string,
    opts?: { replaceAllLocal?: boolean }
  ): Promise<boolean> => {
    if (!authToken || !apiBaseUrl) return false;
    const pullRes = await pullTradesFromNotionBackend({
      baseUrl: apiBaseUrl,
      token: authToken,
    });
    if (!pullRes.ok) {
      setError(pullRes.error);
      return false;
    }

    const { changed, removedIds } = diffNotionSyncedTrades(
      pullRes.data.trades,
      trades
    );
    const incomingIds = new Set(pullRes.data.trades.map((t) => t.id));
    const idsToDelete = opts?.replaceAllLocal
      ? trades.filter((t) => !incomingIds.has(t.id)).map((t) => t.id)
      : removedIds;

    if (changed.length > 0) {
      await upsertTrades(changed);
    }
    if (idsToDelete.length > 0) {
      await deleteTrades(idsToDelete);
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const count = pullRes.data.trades.length;
    const countText =
      count > 0
        ? `Synced ${count} trade${count === 1 ? '' : 's'} from Notion`
        : 'No trade rows with a Symbol/Title were found in this data source';
    const msg = prefixNote ? `${prefixNote} • ${countText}` : countText;
    setStatusNote(msg);
    onSynced?.(msg);
    return true;
  };

  const handleConnectOrVerify = async (): Promise<NotionJournalStatus | null> => {
    if (!authToken || !apiBaseUrl) {
      setError('Sign in to Budgeto Cloud first.');
      return null;
    }

    const dbId = extractNotionDatabaseId(databaseInput);
    const cleanToken = tokenInput.trim();
    if (!cleanToken && !notionStatus?.hasSavedToken) {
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
      const res = await connectNotionJournal({
        baseUrl: apiBaseUrl,
        token: authToken,
        ...(cleanToken ? { notionToken: cleanToken } : {}),
        databaseId: dbId,
        autoSync,
      });

      if (!res.ok) {
        setError(res.error);
        return null;
      }

      // Never keep raw secret tokens lingering in component state once encrypted on backend
      setTokenInput('');
      setDatabaseInput(res.data.databaseId ?? dbId);
      setSelectedDsId(res.data.dataSourceId ?? '');
      onStatusChanged(res.data);

      if (res.data.requiresSelection) {
        setStatusNote(
          `Found ${res.data.dataSources.length} data sources in "${res.data.databaseTitle}". Select one below.`
        );
      } else if (res.data.connected) {
        const label = `Connected to "${res.data.databaseTitle}"${
          res.data.dataSourceName ? ` (${res.data.dataSourceName})` : ''
        }`;
        setStatusNote(label);
        await syncTradesFromConnectedNotion(label);
      }
      return res.data;
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDataSource = async (
    overrideDsId?: string
  ): Promise<NotionJournalStatus | null> => {
    if (!authToken || !apiBaseUrl) return null;
    const dsToUse = (overrideDsId ?? selectedDsId).trim();
    if (!dsToUse) {
      setError('Select a data source from your Notion database');
      return null;
    }

    setBusy(true);
    setError(null);
    setStatusNote(null);
    try {
      const res = await selectNotionDataSource({
        baseUrl: apiBaseUrl,
        token: authToken,
        dataSourceId: dsToUse,
        autoSync,
      });
      if (!res.ok) {
        setError(res.error);
        return null;
      }
      setSelectedDsId(res.data.dataSourceId ?? dsToUse);
      onStatusChanged(res.data);
      const label = `Connected "${res.data.dataSourceName ?? dsToUse}"`;
      setStatusNote(label);
      await syncTradesFromConnectedNotion(label);
      return res.data;
    } finally {
      setBusy(false);
    }
  };

  const handlePullTrades = async (replaceAllLocal = false) => {
    if (!authToken || !apiBaseUrl) return;
    let activeStatus = notionStatus;
    if (!activeStatus?.connected || tokenInput.trim()) {
      activeStatus = await handleConnectOrVerify();
      if (!activeStatus || activeStatus.requiresSelection || !activeStatus.connected) {
        return;
      }
    }

    setBusy(true);
    setError(null);
    try {
      await syncTradesFromConnectedNotion(undefined, { replaceAllLocal });
    } finally {
      setBusy(false);
    }
  };

  const handlePushLocalTrades = async () => {
    if (!authToken || !apiBaseUrl) return;
    let activeStatus = notionStatus;
    if (!activeStatus?.connected || tokenInput.trim()) {
      activeStatus = await handleConnectOrVerify();
      if (!activeStatus || activeStatus.requiresSelection || !activeStatus.connected) {
        return;
      }
    }

    const unsynced = trades.filter((t) => !t.id.startsWith('notion-'));
    if (unsynced.length === 0) {
      setStatusNote('All local trades are already synced with Notion');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const batch = unsynced.slice(0, 20);
      const pushRes = await pushTradesToNotionBackend({
        baseUrl: apiBaseUrl,
        token: authToken,
        trades: batch,
      });
      if (!pushRes.ok) {
        setError(pushRes.error);
        return;
      }

      const idMap = new Map(
        pushRes.data.created.map((item) => [item.localId, item.notionPageId])
      );
      const updatedBatch = batch
        .filter((trade) => idMap.has(trade.id))
        .map((trade) => ({
          ...trade,
          id: `notion-${idMap.get(trade.id)!.replace(/-/g, '')}`,
        }));
      await upsertTrades(updatedBatch);

      const pushed = pushRes.data.created.length;
      const msg = `Pushed ${pushed} local trade${pushed === 1 ? '' : 's'} to Notion`;
      setStatusNote(msg);
      onSynced?.(msg);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    if (!authToken || !apiBaseUrl) return;
    setBusy(true);
    try {
      await disconnectNotionJournal({
        baseUrl: apiBaseUrl,
        token: authToken,
      });
      onStatusChanged(null);
      setTokenInput('');
      setDatabaseInput('');
      setSelectedDsId('');
      setStatusNote(null);
      setError(null);
      onSynced?.('Disconnected Notion Trade Journal');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Notion Trade Journal"
      subtitle="Supports Notion 2025-09-03 multi-data-source databases with backend token security"
      maxHeightPercent={92}
    >
      {!authToken ? (
        <View style={{ gap: spacing.md }}>
          <Card tinted>
            <View style={styles.rowCenter}>
              <ShieldCheck size={20} color={colors.primary} />
              <Text
                style={[
                  typography.heading,
                  { color: colors.text, marginLeft: 8, flex: 1 },
                ]}
              >
                Cloud Sign-In Required
              </Text>
            </View>
            <Text
              style={[
                typography.body,
                { color: colors.muted, marginTop: spacing.sm },
              ]}
            >
              Sign in to Budgeto Cloud so your Notion Integration Token is stored
              encrypted on the backend instead of on browser or device storage.
            </Text>
          </Card>
          <Button
            label="Sign In to Budgeto Cloud"
            onPress={() => {
              onClose();
              router.push('/account');
            }}
          />
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          {notionStatus?.connected ? (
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
                  Linked: {notionStatus.databaseTitle ?? 'Trade Journal'}
                  {notionStatus.dataSourceName
                    ? ` → ${notionStatus.dataSourceName}`
                    : ''}
                </Text>
              </View>
              {notionStatus.detectedColumns.length > 0 ? (
                <Text
                  style={[
                    typography.caption,
                    { color: colors.muted, marginTop: 4 },
                  ]}
                >
                  Columns: {notionStatus.detectedColumns.slice(0, 8).join(', ')}
                  {notionStatus.detectedColumns.length > 8 ? '…' : ''}
                </Text>
              ) : null}
            </Card>
          ) : (
            <Card tinted>
              <Text style={[typography.caption, { color: colors.muted }]}>
                1. Create an Internal Integration in Notion & copy its Secret
                Token.{'\n'}
                2. Open your Trade Journal database → ⋯ → Connections → add
                your integration.{'\n'}
                3. Paste your Database ID (32 chars) or Database URL below. Your
                token is stored encrypted on the backend.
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
                value={tokenInput}
                onChangeText={(t) => {
                  setTokenInput(t);
                  setError(null);
                }}
                secureTextEntry={!showToken}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={
                  notionStatus?.hasSavedToken
                    ? 'Token encrypted on backend (leave blank to keep)'
                    : 'ntn_... or secret_...'
                }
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

          {needsDataSourcePick && dataSources.length > 0 ? (
            <Card tinted>
              <View style={styles.rowCenter}>
                <Database size={16} color={colors.primary} />
                <Text
                  style={[
                    typography.bodySemibold,
                    { color: colors.text, marginLeft: 6 },
                  ]}
                >
                  Select Data Source ({dataSources.length} found)
                </Text>
              </View>
              <Text
                style={[
                  typography.caption,
                  { color: colors.muted, marginTop: 4, marginBottom: 8 },
                ]}
              >
                This Notion database has multiple tables/data sources. Choose
                which one holds your Budgeto trades:
              </Text>
              <View style={styles.chipRow}>
                {dataSources.map((ds) => (
                  <Chip
                    key={ds.id}
                    label={ds.name}
                    selected={selectedDsId === ds.id}
                    onPress={() => {
                      setSelectedDsId(ds.id);
                      setError(null);
                    }}
                  />
                ))}
              </View>
              <View style={{ marginTop: spacing.md }}>
                <Button
                  label="Use Selected Data Source"
                  loading={busy}
                  onPress={() => void handleConfirmDataSource()}
                />
              </View>
            </Card>
          ) : null}

          <ToggleRow
            title="Auto-sync new Budgeto trades to Notion"
            subtitle="Automatically creates a Notion record when you log a trade"
            value={autoSync}
            onValueChange={(next) => {
              setAutoSync(next);
              if (notionStatus?.connected && authToken && apiBaseUrl) {
                void updateNotionPreferences({
                  baseUrl: apiBaseUrl,
                  token: authToken,
                  autoSync: next,
                }).then((res) => {
                  if (res.ok) onStatusChanged(res.data);
                });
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
            label={
              notionStatus?.requiresSelection
                ? 'Refresh Database & Data Sources'
                : 'Save & Test Connection'
            }
            loading={busy}
            leftIcon={<Link2 size={16} color={colors.white} />}
            onPress={() => void handleConnectOrVerify()}
          />

          {notionStatus?.connected ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button
                  label="Pull from Notion"
                  variant="secondary"
                  loading={busy}
                  leftIcon={<RefreshCw size={15} color={colors.primary} />}
                  onPress={() => void handlePullTrades(false)}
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
              {trades.some((t) => !t.id.startsWith('notion-')) ? (
                <Button
                  label="Replace Local List with Notion Only"
                  variant="ghost"
                  loading={busy}
                  onPress={() => void handlePullTrades(true)}
                />
              ) : null}
            </View>
          ) : null}

          {notionStatus?.databaseId ? (
            <Button
              label="Disconnect Notion"
              variant="ghost"
              loading={busy}
              leftIcon={<Trash2 size={16} color={colors.danger} />}
              onPress={() => void handleDisconnect()}
            />
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  rowCenter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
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
