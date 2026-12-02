import { createApp } from './app';
import { connectMongo } from './config/db';
import { assertStartupEnv, loadEnv } from './config/env';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  assertStartupEnv(env);

  await connectMongo(env.mongodbUri);
  console.log('[Budgeto API] Connected to MongoDB Atlas');

  const app = createApp(env);
  app.listen(env.port, () => {
    console.log(`[Budgeto API] Listening on http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Budgeto API] Startup failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
