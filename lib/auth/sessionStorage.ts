import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'budgeto.auth.token.v1';
const API_URL_KEY = 'budgeto.auth.apiUrl.v1';
const NOTION_CONFIG_KEY = 'budgeto.notion.journal.v1';

export interface StoredNotionConfig {
  token: string;
  databaseId: string;
  databaseTitle?: string;
  autoSync: boolean;
}

export async function getStoredAuthToken(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(TOKEN_KEY);
      }
      return null;
    }
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setStoredAuthToken(token: string | null): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        if (token) localStorage.setItem(TOKEN_KEY, token);
        else localStorage.removeItem(TOKEN_KEY);
      }
      return;
    }
    if (token) {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors cleanly
  }
}

export async function getStoredApiUrl(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        return localStorage.getItem(API_URL_KEY);
      }
      return null;
    }
    return await SecureStore.getItemAsync(API_URL_KEY);
  } catch {
    return null;
  }
}

export async function setStoredApiUrl(url: string | null): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        if (url) localStorage.setItem(API_URL_KEY, url);
        else localStorage.removeItem(API_URL_KEY);
      }
      return;
    }
    if (url) {
      await SecureStore.setItemAsync(API_URL_KEY, url);
    } else {
      await SecureStore.deleteItemAsync(API_URL_KEY);
    }
  } catch {
    // Ignore storage errors cleanly
  }
}

export async function getStoredNotionConfig(): Promise<StoredNotionConfig | null> {
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        raw = localStorage.getItem(NOTION_CONFIG_KEY);
      }
    } else {
      raw = await SecureStore.getItemAsync(NOTION_CONFIG_KEY);
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredNotionConfig>;
    if (!parsed.token || !parsed.databaseId) return null;
    return {
      token: String(parsed.token),
      databaseId: String(parsed.databaseId),
      databaseTitle: parsed.databaseTitle ? String(parsed.databaseTitle) : undefined,
      autoSync: Boolean(parsed.autoSync),
    };
  } catch {
    return null;
  }
}

export async function setStoredNotionConfig(
  config: StoredNotionConfig | null
): Promise<void> {
  try {
    const serialized = config ? JSON.stringify(config) : null;
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        if (serialized) localStorage.setItem(NOTION_CONFIG_KEY, serialized);
        else localStorage.removeItem(NOTION_CONFIG_KEY);
      }
      return;
    }
    if (serialized) {
      await SecureStore.setItemAsync(NOTION_CONFIG_KEY, serialized);
    } else {
      await SecureStore.deleteItemAsync(NOTION_CONFIG_KEY);
    }
  } catch {
    // Ignore storage errors cleanly
  }
}
