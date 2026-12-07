import http from 'node:http';
import { AddressInfo } from 'node:net';

import { createApp, parseAllowedOrigins } from '../src/app';
import { assertStartupEnv, ServerEnv } from '../src/config/env';
import {
  signAccessToken,
  verifyAccessToken,
} from '../src/middleware/auth';
import { computeIndianMetalRates } from '../src/routes/market';
import { snapshotPayloadSchema } from '../src/routes/sync';

function makeTestEnv(overrides: Partial<ServerEnv> = {}): ServerEnv {
  return {
    nodeEnv: 'production',
    port: 0,
    corsOrigin: 'https://budgeto.app',
    mongodbUri: 'mongodb+srv://user:pass@cluster0.mongodb.net/budgeto',
    jwtSecret: 'test-super-secret-jwt-key-1234567890',
    googleClientIds: [],
    metalpriceApiKey: '',
    twelvedataApiKey: '',
    ...overrides,
  };
}

describe('Budgeto Phase 2 Backend helpers & security hardening', () => {
  it('signs and verifies JWT access tokens safely', () => {
    const secret = 'test-super-secret-jwt-key-1234567890';
    const token = signAccessToken(
      { sub: 'user-123', email: 'anand@example.com' },
      secret
    );
    const verified = verifyAccessToken(token, secret);
    expect(verified).toEqual({
      sub: 'user-123',
      email: 'anand@example.com',
    });

    expect(() => verifyAccessToken(token, 'wrong-secret')).toThrow();
  });

  it('converts troy ounce INR metal rates to 10g Gold 24K/22K and 1kg Silver', () => {
    const out = computeIndianMetalRates({
      inrPerOunceGold: 248_827.81, // ~₹8,000 per gram
      inrPerOunceSilver: 3_110.35, // ~₹100 per gram
    });
    expect(out.gold24kPer10gInr).toBe(80_000);
    expect(out.gold22kPer10gInr).toBe(Math.round(80_000 * (22 / 24)));
    expect(out.silverPerKgInr).toBe(100_000);
  });

  it('validates Budgeto snapshot payloads and rejects oversized arrays via Zod', () => {
    const valid = snapshotPayloadSchema.safeParse({
      version: 2,
      exportedAt: '2026-12-02T10:00:00Z',
      settings: { userName: 'Anand', currency: 'INR' },
      buckets: [],
      categories: [],
      incomeStreams: [],
      incomes: [],
      expenses: [],
      goals: [],
    });
    expect(valid.success).toBe(true);

    const invalid = snapshotPayloadSchema.safeParse({
      version: 'bad',
      settings: {},
    });
    expect(invalid.success).toBe(false);

    const oversizedBuckets = snapshotPayloadSchema.safeParse({
      version: 2,
      exportedAt: '2026-12-02T10:00:00Z',
      settings: { userName: 'Anand', currency: 'INR' },
      buckets: Array.from({ length: 55 }, () => ({})),
      categories: [],
      incomeStreams: [],
      incomes: [],
      expenses: [],
      goals: [],
    });
    expect(oversizedBuckets.success).toBe(false);
  });

  it('rejects unresolved <cluster> placeholders and wildcard CORS in production on startup', () => {
    expect(() =>
      assertStartupEnv(
        makeTestEnv({
          mongodbUri:
            'mongodb+srv://user:pass@<cluster>.mongodb.net/budgeto?retryWrites=true&w=majority',
        })
      )
    ).toThrow(/Unresolved placeholder "<cluster>"/);

    expect(() =>
      assertStartupEnv(
        makeTestEnv({
          nodeEnv: 'production',
          corsOrigin: '*',
        })
      )
    ).toThrow(/CORS_ORIGIN=\* is not permitted in production/);
  });

  it('parses CORS allowlists while ignoring wildcards', () => {
    expect(parseAllowedOrigins('*, https://budgeto.app , https://app.budgeto.app')).toEqual([
      'https://budgeto.app',
      'https://app.budgeto.app',
    ]);
    expect(parseAllowedOrigins('*')).toEqual([]);
  });

  it('enforces CORS, HTTPS forwarded check, content-type, auth, and clean error JSON over HTTP', async () => {
    const app = createApp(makeTestEnv());
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      // 1. Health omits x-powered-by
      const healthRes = await fetch(`${base}/health`);
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers.get('x-powered-by')).toBeNull();

      // 2. Plain HTTP forwarded proto blocked in production
      const httpForwardedRes = await fetch(`${base}/health`, {
        headers: { 'x-forwarded-proto': 'http' },
      });
      expect(httpForwardedRes.status).toBe(403);

      // 3. Disallowed Origin rejected cleanly without stack trace
      const badCorsRes = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: {
          Origin: 'https://evil.example',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: 'a@b.com', password: 'password123' }),
      });
      expect(badCorsRes.status).toBe(403);
      const badCorsBody = (await badCorsRes.json()) as Record<string, unknown>;
      expect(badCorsBody.error).toBe('Origin not allowed by CORS');
      expect(badCorsBody.stack).toBeUndefined();

      // 4. Malformed JSON returns 400 cleanly without stack trace
      const badJsonRes = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: {
          Origin: 'https://budgeto.app',
          'Content-Type': 'application/json',
        },
        body: '{invalid-json',
      });
      expect(badJsonRes.status).toBe(400);
      const badJsonBody = (await badJsonRes.json()) as Record<string, unknown>;
      expect(badJsonBody.error).toBe('Invalid JSON request body');
      expect(badJsonBody.stack).toBeUndefined();

      // 5. Non-JSON Content-Type rejected with 415
      const badTypeRes = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: 'hello',
      });
      expect(badTypeRes.status).toBe(415);

      // 6. Invalid market symbol query rejected with 400
      const badSymRes = await fetch(`${base}/api/market/indices?symbols=AAPL;DROP`);
      expect(badSymRes.status).toBe(400);

      // 7. Protected sync & account delete routes require bearer auth
      const syncRes = await fetch(`${base}/api/sync/snapshot`);
      expect(syncRes.status).toBe(401);

      const delRes = await fetch(`${base}/api/auth/account`, {
        method: 'DELETE',
      });
      expect(delRes.status).toBe(401);

      // 8. 404 hides stack traces
      const notFoundRes = await fetch(`${base}/does-not-exist`);
      expect(notFoundRes.status).toBe(404);
      const nfBody = (await notFoundRes.json()) as Record<string, unknown>;
      expect(nfBody.error).toBe('Not found');
      expect(nfBody.stack).toBeUndefined();
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
