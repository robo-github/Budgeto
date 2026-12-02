import cors from 'cors';
import express, { Application, Request, Response } from 'express';
import helmet from 'helmet';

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

  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'budgeto-api',
      googleOAuthConfigured: env.googleClientIds.length > 0,
      metalsConfigured: Boolean(env.metalpriceApiKey),
      indicesConfigured: Boolean(env.twelvedataApiKey),
    });
  });

  app.use('/api/auth', createAuthRouter(env));
  app.use('/api/sync', createSyncRouter(env));
  app.use('/api/market', createMarketRouter(env));

  return app;
}
