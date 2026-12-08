import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'budgeto.auth.token.v1';
const API_URL_KEY = 'budgeto.auth.apiUrl.v1';
const LEGACY_NOTION_CONFIG_KEY = 'budgeto.notion.journal.v1';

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

/**
 * Clears any legacy client-side Notion secret stored before migrating
 * Notion tokens exclusively to the encrypted backend.
 */
export async function clearLegacyStoredNotionConfig(): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(LEGACY_NOTION_CONFIG_KEY);
      }
      return;
    }
    await SecureStore.deleteItemAsync(LEGACY_NOTION_CONFIG_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}
