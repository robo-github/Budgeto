import { Platform } from 'react-native';
import { create } from 'zustand';

import {
  API_CONFIG,
  changeAccountPassword,
  CloudUser,
  deleteCloudAccount,
  fetchCurrentUser,
  isSafeApiUrl,
  loginWithEmail,
  loginWithGoogleIdToken,
  pullCloudSnapshot,
  pushCloudSnapshot,
  registerWithEmail,
} from '@/lib/api';
import {
  getStoredApiUrl,
  getStoredAuthToken,
  setStoredApiUrl,
  setStoredAuthToken,
} from '@/lib/auth/sessionStorage';
import { getLocalFinanceRepository } from '@/repositories';

import { useFinanceStore } from './useFinanceStore';

interface AuthState {
  authHydrated: boolean;
  authBusy: boolean;
  user: CloudUser | null;
  token: string | null;
  apiBaseUrl: string;
  lastSyncedAt: string | null;
  authError: string | null;

  hydrateAuth: () => Promise<void>;
  setApiBaseUrl: (url: string) => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<boolean>;
  signUpEmail: (name: string, email: string, password: string) => Promise<boolean>;
  signInGoogle: (idToken: string) => Promise<boolean>;
  changePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteAccount: () => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  pushLocalToCloud: () => Promise<{ ok: boolean; error?: string }>;
  pullCloudToLocal: () => Promise<{ ok: boolean; error?: string; hadData?: boolean }>;
  clearAuthError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  authHydrated: false,
  authBusy: false,
  user: null,
  token: null,
  apiBaseUrl: API_CONFIG.defaultBackendUrl,
  lastSyncedAt: null,
  authError: null,

  clearAuthError: () => set({ authError: null }),

  hydrateAuth: async () => {
    const [storedToken, storedUrl] = await Promise.all([
      getStoredAuthToken(),
      getStoredApiUrl(),
    ]);
    const isStaleLocalhostOnPhone =
      Platform.OS !== 'web' &&
      Boolean(storedUrl) &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(storedUrl ?? '');
    if (isStaleLocalhostOnPhone) {
      await setStoredApiUrl(null);
    }
    const rawUrl =
      API_CONFIG.defaultBackendUrl ||
      (isStaleLocalhostOnPhone ? '' : storedUrl) ||
      '';
    const effectiveUrl = rawUrl && isSafeApiUrl(rawUrl) ? rawUrl : '';

    if (!storedToken || !effectiveUrl) {
      set({
        authHydrated: true,
        apiBaseUrl: effectiveUrl,
        token: storedToken,
      });
      return;
    }

    const meRes = await fetchCurrentUser({
      baseUrl: effectiveUrl,
      token: storedToken,
    });

    if (meRes.ok) {
      set({
        authHydrated: true,
        apiBaseUrl: effectiveUrl,
        token: storedToken,
        user: meRes.data.user,
      });
    } else if (meRes.statusCode === 401) {
      await setStoredAuthToken(null);
      set({
        authHydrated: true,
        apiBaseUrl: effectiveUrl,
        token: null,
        user: null,
      });
    } else {
      // Offline when opening -> retain token so session stays signed in once back online
      set({
        authHydrated: true,
        apiBaseUrl: effectiveUrl,
        token: storedToken,
      });
    }
  },

  setApiBaseUrl: async (url) => {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean && !isSafeApiUrl(clean)) {
      set({ authError: 'HTTPS is required for cloud sync server URLs.' });
      return;
    }
    await setStoredApiUrl(clean || null);
    set({ apiBaseUrl: clean, authError: null });
  },

  signInEmail: async (email, password) => {
    const { apiBaseUrl } = get();
    set({ authBusy: true, authError: null });
    const res = await loginWithEmail({ baseUrl: apiBaseUrl, email, password });
    if (!res.ok) {
      set({ authBusy: false, authError: res.error });
      return false;
    }
    await setStoredAuthToken(res.data.token);
    set({
      authBusy: false,
      token: res.data.token,
      user: res.data.user,
      authError: null,
    });
    return true;
  },

  signUpEmail: async (name, email, password) => {
    const { apiBaseUrl } = get();
    set({ authBusy: true, authError: null });
    const res = await registerWithEmail({
      baseUrl: apiBaseUrl,
      name,
      email,
      password,
    });
    if (!res.ok) {
      set({ authBusy: false, authError: res.error });
      return false;
    }
    await setStoredAuthToken(res.data.token);
    set({
      authBusy: false,
      token: res.data.token,
      user: res.data.user,
      authError: null,
    });
    return true;
  },

  signInGoogle: async (idToken) => {
    const { apiBaseUrl } = get();
    set({ authBusy: true, authError: null });
    const res = await loginWithGoogleIdToken({ baseUrl: apiBaseUrl, idToken });
    if (!res.ok) {
      set({ authBusy: false, authError: res.error });
      return false;
    }
    await setStoredAuthToken(res.data.token);
    set({
      authBusy: false,
      token: res.data.token,
      user: res.data.user,
      authError: null,
    });
    return true;
  },

  signOut: async () => {
    await setStoredAuthToken(null);
    set({
      token: null,
      user: null,
      lastSyncedAt: null,
      authError: null,
    });
  },

  changePassword: async (currentPassword, newPassword) => {
    const { apiBaseUrl, token } = get();
    if (!token || !apiBaseUrl) {
      return { ok: false, error: 'Sign in first before changing password' };
    }
    set({ authBusy: true });
    const res = await changeAccountPassword({
      baseUrl: apiBaseUrl,
      token,
      currentPassword,
      newPassword,
    });
    set({ authBusy: false });
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    return { ok: true };
  },

  deleteAccount: async () => {
    const { apiBaseUrl, token } = get();
    if (!token || !apiBaseUrl) {
      return { ok: false, error: 'Sign in first to delete your cloud account' };
    }
    set({ authBusy: true });
    const res = await deleteCloudAccount({
      baseUrl: apiBaseUrl,
      token,
    });
    if (!res.ok) {
      set({ authBusy: false });
      return { ok: false, error: res.error };
    }
    await setStoredAuthToken(null);
    set({
      authBusy: false,
      token: null,
      user: null,
      lastSyncedAt: null,
      authError: null,
    });
    return { ok: true };
  },

  pushLocalToCloud: async () => {
    const { apiBaseUrl, token } = get();
    if (!token || !apiBaseUrl) {
      return { ok: false, error: 'Sign in with a valid server URL first' };
    }
    set({ authBusy: true });
    try {
      const repo = await getLocalFinanceRepository();
      const snapshot = await repo.loadSnapshot();
      const res = await pushCloudSnapshot({
        baseUrl: apiBaseUrl,
        token,
        snapshot,
      });
      if (!res.ok) {
        set({ authBusy: false });
        return { ok: false, error: res.error };
      }
      set({ authBusy: false, lastSyncedAt: res.data.syncedAt });
      return { ok: true };
    } catch {
      set({ authBusy: false });
      return { ok: false, error: 'Unexpected error syncing to cloud' };
    }
  },

  pullCloudToLocal: async () => {
    const { apiBaseUrl, token } = get();
    if (!token || !apiBaseUrl) {
      return { ok: false, error: 'Sign in with a valid server URL first' };
    }
    set({ authBusy: true });
    try {
      const res = await pullCloudSnapshot({ baseUrl: apiBaseUrl, token });
      if (!res.ok) {
        set({ authBusy: false });
        return { ok: false, error: res.error };
      }
      if (!res.data.hasSnapshot || !res.data.snapshot) {
        set({ authBusy: false });
        return { ok: true, hadData: false };
      }
      await useFinanceStore.getState().importSnapshotData(res.data.snapshot);
      set({ authBusy: false, lastSyncedAt: res.data.syncedAt });
      return { ok: true, hadData: true };
    } catch {
      set({ authBusy: false });
      return { ok: false, error: 'Failed to restore snapshot from cloud' };
    }
  },
}));
