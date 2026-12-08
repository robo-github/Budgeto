import cors from 'cors';
import express, { Application, NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';

import { ServerEnv } from './config/env';
import { createAuthRouter } from './routes/auth';
import { createMarketRouter } from './routes/market';
import { createNotionRouter } from './routes/notion';
import { createSyncRouter } from './routes/sync';

export function parseAllowedOrigins(rawCorsOrigin: string): string[] {
  return rawCorsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');
}

export function createApp(env: ServerEnv): Application {
  const app = express();
  const isProd = (env.nodeEnv ?? 'production') === 'production';
  const allowedOrigins = parseAllowedOrigins(env.corsOrigin);

  app.set('trust proxy', 1);
  app.set('env', env.nodeEnv ?? 'production');
  app.disable('x-powered-by');

  app.use(
    helmet({
      hsts: isProd
        ? { maxAge: 31_536_000, includeSubDomains: true }
        : false,
      crossOriginResourcePolicy: { policy: 'same-site' },
    })
  );

  if (isProd) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      const forwardedProto = req.headers['x-forwarded-proto'];
      const proto = Array.isArray(forwardedProto)
        ? forwardedProto[0]
        : forwardedProto;
      if (proto && proto.toLowerCase() === 'http') {
        res.status(403).json({ error: 'HTTPS is required' });
        return;
      }
      next();
    });
  }

  app.use(
    cors({
      origin: (origin, callback) => {
        // Native mobile apps & non-browser callers omit the Origin header.
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        const corsErr = Object.assign(new Error('Origin not allowed by CORS'), {
          status: 403,
        });
        callback(corsErr);
      },
      credentials: true,
    })
  );

  // Reject non-JSON uploads / unsupported content types before body parsing
  app.use((req: Request, res: Response, next: NextFunction) => {
    const contentLength = Number(req.headers['content-length'] ?? '0');
    const hasBody =
      contentLength > 0 || req.headers['transfer-encoding'] !== undefined;
    if (
      hasBody &&
      ['POST', 'PUT', 'PATCH'].includes(req.method) &&
      !req.is('application/json')
    ) {
      res.status(415).json({ error: 'Content-Type must be application/json' });
      return;
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'budgeto-api',
      health: '/health',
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
  app.use('/api/notion', createNotionRouter(env));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(
    (err: unknown, _req: Request, res: Response, next: NextFunction) => {
      if (res.headersSent) {
        next(err);
        return;
      }

      const typed = err as {
        status?: unknown;
        type?: unknown;
        message?: unknown;
      };

      if (typed?.type === 'entity.too.large') {
        res.status(413).json({ error: 'Request payload exceeds 2 MB limit' });
        return;
      }

      if (err instanceof SyntaxError && typed?.status === 400) {
        res.status(400).json({ error: 'Invalid JSON request body' });
        return;
      }

      const status =
        typeof typed?.status === 'number' && typed.status >= 400 && typed.status < 600
          ? typed.status
          : 500;
      const message =
        status < 500 && err instanceof Error
          ? err.message
          : 'Internal server error';

      if (status >= 500) {
        // Log only safe error summary (never request bodies, headers, tokens, or passwords)
        console.error(
          '[Budgeto API] Internal error:',
          err instanceof Error ? err.message : 'Unknown error'
        );
      }
      res.status(status).json({ error: message });
    }
  );

  return app;
}
