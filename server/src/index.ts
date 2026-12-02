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
    console.log(`[Budgeto API] Listening on http://localhost:${env.port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[Budgeto API] Received ${signal}, shutting down cleanly...`);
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
