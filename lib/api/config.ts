export const API_CONFIG = {
  mfapiBaseUrl: 'https://api.mfapi.in',
  worldBankBaseUrl: 'https://api.worldbank.org/v2',
  frankfurterBaseUrl: 'https://api.frankfurter.dev/v1',
  defaultBackendUrl:
    (process.env.EXPO_PUBLIC_API_URL || 'https://budgeto-vrj9.onrender.com')
      .trim()
      .replace(/\/+$/, ''),
  googleClientIds: {
    web: (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '').trim(),
    android: (process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID ?? '').trim(),
    ios: (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '').trim(),
  },
  timeoutMs: 8_000,
  backendTimeoutMs: 65_000,
  maxRetries: 2,
  retryBackoffBaseMs: 350,
} as const;

export const API_CACHE_TTL_MS = {
  nav: 24 * 60 * 60 * 1000, // 24 hours
  inflation: 30 * 24 * 60 * 60 * 1000, // 30 days
  currency: 12 * 60 * 60 * 1000, // 12 hours
} as const;

export const DEFAULT_INDIA_INFLATION_PERCENT = 6.0;

export const API_DISCLAIMER = 'Estimates based on past data, not guaranteed';

