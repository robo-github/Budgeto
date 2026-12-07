import { createApp } from './app';
import { connectMongo, disconnectMongo } from './config/db';
import { assertStartupEnv, loadEnv } from './config/env';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  assertStartupEnv(env);

  await connectMongo(env.mongodbUri);
  console.log('[Budgeto API] Connected to MongoDB Atlas');

  const app = createApp(env);
  const server = app.listen(env.port, () => {
    console.log(`[Budgeto API] Listening on port ${env.port} (${env.nodeEnv ?? 'production'})`);
  });

  // Prevent reverse-proxy 502s from idle keep-alive races
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 30_000;

  const shutdown = (signal: string) => {
    console.log(`[Budgeto API] Received ${signal}, shutting down cleanly...`);
    const forceTimer = setTimeout(() => {
      process.exit(1);
    }, 10_000);
    forceTimer.unref();
    server.close(async () => {
      await disconnectMongo();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[Budgeto API] Startup failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
