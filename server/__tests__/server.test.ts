import { assertStartupEnv } from '../src/config/env';
import {
  signAccessToken,
  verifyAccessToken,
} from '../src/middleware/auth';
import { computeIndianMetalRates } from '../src/routes/market';
import { snapshotPayloadSchema } from '../src/routes/sync';

describe('Budgeto Phase 2 Backend helpers', () => {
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

  it('validates Budgeto snapshot payloads via Zod', () => {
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
  });

  it('rejects unresolved <cluster> placeholders in MONGODB_URI on startup', () => {
    expect(() =>
      assertStartupEnv({
        port: 4000,
        corsOrigin: '*',
        mongodbUri:
          'mongodb+srv://user:pass@<cluster>.mongodb.net/budgeto?retryWrites=true&w=majority',
        jwtSecret: 'a-very-secure-secret-key-at-least-32-chars',
        googleClientIds: [],
        metalpriceApiKey: '',
        twelvedataApiKey: '',
      })
    ).toThrow(/Unresolved placeholder "<cluster>"/);
  });
});
