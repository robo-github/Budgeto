import cors from 'cors';
import express, { Application, NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';

import { ServerEnv } from './config/env';
import { createAuthRouter } from './routes/auth';
import { createMarketRouter } from './routes/market';
import { createSyncRouter } from './routes/sync';

export function createApp(env: ServerEnv): Application {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(','),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'budgeto-api',
      health: '/health',
      endpoints: ['/health', '/api/auth', '/api/sync', '/api/market'],
    });
  });

  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'budgeto-api',
      dbConnected: mongoose.connection.readyState === 1,
      googleOAuthConfigured: env.googleClientIds.length > 0,
      metalsConfigured: Boolean(env.metalpriceApiKey),
      indicesConfigured: Boolean(env.twelvedataApiKey),
    });
  });

  app.use('/api/auth', createAuthRouter(env));
  app.use('/api/sync', createSyncRouter(env));
  app.use('/api/market', createMarketRouter(env));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const message =
        status < 500 && err instanceof Error
          ? err.message
          : 'Internal server error';
      if (status >= 500) {
        console.error('[Budgeto API] Unhandled error:', err);
      }
      res.status(status).json({ error: message });
    }
  );

  return app;
}
