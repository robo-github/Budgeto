import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .optional()
    .default('production'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().optional().default(''),
  MONGODB_URI: z.string().optional().default(''),
  JWT_SECRET: z.string().optional().default(''),
  GOOGLE_WEB_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_ANDROID_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_IOS_CLIENT_ID: z.string().optional().default(''),
  METALPRICE_API_KEY: z.string().optional().default(''),
  TWELVEDATA_API_KEY: z.string().optional().default(''),
  NOTION_TOKEN: z.string().optional().default(''),
});

export interface ServerEnv {
  nodeEnv?: 'development' | 'production' | 'test';
  port: number;
  corsOrigin: string;
  mongodbUri: string;
  jwtSecret: string;
  googleClientIds: string[];
  metalpriceApiKey: string;
  twelvedataApiKey: string;
  notionToken?: string;
}

export function loadEnv(): ServerEnv {
  const parsed = envSchema.parse(process.env);
  const googleClientIds = [
    parsed.GOOGLE_WEB_CLIENT_ID,
    parsed.GOOGLE_ANDROID_CLIENT_ID,
    parsed.GOOGLE_IOS_CLIENT_ID,
  ]
    .map((id) => id.trim())
    .filter(Boolean);

  return {
    nodeEnv: parsed.NODE_ENV,
    port: parsed.PORT,
    corsOrigin: parsed.CORS_ORIGIN,
    mongodbUri: parsed.MONGODB_URI.trim(),
    jwtSecret: parsed.JWT_SECRET.trim(),
    googleClientIds,
    metalpriceApiKey: parsed.METALPRICE_API_KEY.trim(),
    twelvedataApiKey: parsed.TWELVEDATA_API_KEY.trim(),
    notionToken: parsed.NOTION_TOKEN.trim(),
  };
}

export function assertStartupEnv(env: ServerEnv): void {
  const placeholderMatch = env.mongodbUri.match(/<[^>\s]+>/);
  if (!env.mongodbUri || placeholderMatch) {
    const hint = placeholderMatch
      ? ` Unresolved placeholder "${placeholderMatch[0]}" found — paste your exact Atlas connection string from Atlas -> Connect -> Drivers.`
      : '';
    throw new Error(
      `Missing valid MONGODB_URI in server/.env.${hint}`
    );
  }
  if (!env.jwtSecret || env.jwtSecret.length < 16 || env.jwtSecret.startsWith('replace-')) {
    throw new Error(
      'Missing secure JWT_SECRET (min 16 characters) in server/.env.'
    );
  }
  if ((env.nodeEnv ?? 'production') === 'production' && env.corsOrigin.trim() === '*') {
    throw new Error(
      'CORS_ORIGIN=* is not permitted in production. Set CORS_ORIGIN to comma-separated allowed site origins or leave blank for native mobile clients.'
    );
  }
}
