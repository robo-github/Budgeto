import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { toISODateString } from '@/lib/formatters';
import { AppDataSnapshot } from '@/types';

import {
  BackupParseResult,
  parseAndValidateBackupJson,
} from './backupValidation';

export async function exportJsonBackup(
  snapshot: AppDataSnapshot
): Promise<boolean> {
  const filename = `budgeto-backup-${toISODateString(new Date())}.json`;
  const jsonText = JSON.stringify(snapshot, null, 2);

  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return true;
    }
    return false;
  }

  const file = new File(Paths.cache, filename);
  file.write(jsonText);
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Save Budgeto JSON Backup',
    });
    return true;
  }
  return false;
}

const MAX_BACKUP_BYTES = 2 * 1024 * 1024; // 2 MB cap

function isAllowedJsonBackupFile(name?: string, mimeType?: string): boolean {
  const lowerName = (name ?? '').toLowerCase();
  const lowerMime = (mimeType ?? '').toLowerCase();
  const hasJsonExt = lowerName.endsWith('.json');
  const hasJsonMime =
    lowerMime === 'application/json' || lowerMime === 'text/json';
  return hasJsonExt || hasJsonMime;
}

export async function pickAndValidateJsonBackup(): Promise<
  BackupParseResult | { canceled: true }
> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: ['application/json'],
    copyToCacheDirectory: true,
  });

  if (picked.canceled || !picked.assets || picked.assets.length === 0) {
    return { canceled: true };
  }

  const asset = picked.assets[0];
  if (!asset) {
    return { canceled: true };
  }

  if (!isAllowedJsonBackupFile(asset.name, asset.mimeType)) {
    return {
      ok: false,
      error: 'Unsupported file type. Select a valid .json Budgeto backup file.',
    };
  }

  if (typeof asset.size === 'number' && asset.size > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error: 'Backup file exceeds the 2 MB maximum size limit.',
    };
  }

  let rawText = '';
  if (Platform.OS === 'web') {
    const resp = await fetch(asset.uri);
    rawText = await resp.text();
  } else {
    const file = new File(asset.uri);
    rawText = await file.text();
  }

  if (rawText.length > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error: 'Backup file exceeds the 2 MB maximum size limit.',
    };
  }

  return parseAndValidateBackupJson(rawText);
}

