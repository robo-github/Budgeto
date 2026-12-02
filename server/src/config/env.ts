import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('*'),
  MONGODB_URI: z.string().optional().default(''),
  JWT_SECRET: z.string().optional().default(''),
  GOOGLE_WEB_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_ANDROID_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_IOS_CLIENT_ID: z.string().optional().default(''),
  METALPRICE_API_KEY: z.string().optional().default(''),
  TWELVEDATA_API_KEY: z.string().optional().default(''),
});

export interface ServerEnv {
  port: number;
  corsOrigin: string;
  mongodbUri: string;
  jwtSecret: string;
  googleClientIds: string[];
  metalpriceApiKey: string;
  twelvedataApiKey: string;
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
    port: parsed.PORT,
    corsOrigin: parsed.CORS_ORIGIN,
    mongodbUri: parsed.MONGODB_URI.trim(),
    jwtSecret: parsed.JWT_SECRET.trim(),
    googleClientIds,
    metalpriceApiKey: parsed.METALPRICE_API_KEY.trim(),
    twelvedataApiKey: parsed.TWELVEDATA_API_KEY.trim(),
  };
}

export function assertStartupEnv(env: ServerEnv): void {
  if (!env.mongodbUri || env.mongodbUri.includes('<username>')) {
    throw new Error(
      'Missing valid MONGODB_URI in server/.env. Copy server/.env.example to server/.env and add your MongoDB Atlas connection string.'
    );
  }
  if (!env.jwtSecret || env.jwtSecret.length < 16 || env.jwtSecret.startsWith('replace-')) {
    throw new Error(
      'Missing secure JWT_SECRET (min 16 characters) in server/.env.'
    );
  }
}
