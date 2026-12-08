import http from 'node:http';
import { AddressInfo } from 'node:net';
import express from 'express';

import { ServerEnv } from '../src/config/env';
import { signAccessToken } from '../src/middleware/auth';
import { UserNotionConfigModel } from '../src/models/UserNotionConfig';
import { createNotionRouter } from '../src/routes/notion';
import {
  NOTION_API_VERSION,
  validateBudgetoTradeSchema,
} from '../src/services/notion';
import { decryptSecret, encryptSecret } from '../src/utils/secretCrypto';

function makeTestEnv(overrides: Partial<ServerEnv> = {}): ServerEnv {
  return {
    nodeEnv: 'test',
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

interface StoredConfigDoc {
  userId: string;
  encryptedToken?: string;
  databaseId: string;
  databaseTitle: string;
  dataSourceId?: string;
  dataSourceName?: string;
  dataSources: { id: string; name: string }[];
  detectedColumns: string[];
  autoSync: boolean;
  save: () => Promise<StoredConfigDoc>;
}

function installInMemoryNotionConfigStore() {
  const store = new Map<string, StoredConfigDoc>();

  const attachSave = (doc: StoredConfigDoc): StoredConfigDoc => {
    doc.save = async () => {
      store.set(doc.userId, doc);
      return doc;
    };
    return doc;
  };

  const findOneSpy = jest
    .spyOn(UserNotionConfigModel, 'findOne')
    .mockImplementation(((filter: { userId?: string }) => {
      const doc = filter?.userId ? store.get(filter.userId) ?? null : null;
      const queryLike = {
        select: () => Promise.resolve(doc),
        then: (
          onFulfilled?: (val: StoredConfigDoc | null) => unknown,
          onRejected?: (err: unknown) => unknown
        ) => Promise.resolve(doc).then(onFulfilled, onRejected),
      };
      return queryLike as unknown as ReturnType<
        typeof UserNotionConfigModel.findOne
      >;
    }) as typeof UserNotionConfigModel.findOne);

  const findOneAndUpdateSpy = jest
    .spyOn(UserNotionConfigModel, 'findOneAndUpdate')
    .mockImplementation(((
      filter: { userId: string },
      update: { $set?: Partial<StoredConfigDoc>; $unset?: Record<string, string> }
    ) => {
      const prev: StoredConfigDoc = store.get(filter.userId) ?? {
        userId: filter.userId,
        databaseId: '',
        databaseTitle: '',
        dataSources: [],
        detectedColumns: [],
        autoSync: true,
        save: () => Promise.resolve({} as StoredConfigDoc),
      };
      const next: StoredConfigDoc = attachSave({
        ...prev,
        ...(update.$set ?? {}),
      });
      if (update.$unset) {
        if ('dataSourceId' in update.$unset) delete next.dataSourceId;
        if ('dataSourceName' in update.$unset) delete next.dataSourceName;
      }
      store.set(filter.userId, next);
      return Promise.resolve(next) as unknown as ReturnType<
        typeof UserNotionConfigModel.findOneAndUpdate
      >;
    }) as typeof UserNotionConfigModel.findOneAndUpdate);

  const deleteManySpy = jest
    .spyOn(UserNotionConfigModel, 'deleteMany')
    .mockImplementation(((filter: { userId?: string }) => {
      const deletedCount = filter?.userId && store.delete(filter.userId) ? 1 : 0;
      return Promise.resolve({
        acknowledged: true,
        deletedCount,
      }) as unknown as ReturnType<typeof UserNotionConfigModel.deleteMany>;
    }) as typeof UserNotionConfigModel.deleteMany);

  return {
    store,
    restore: () => {
      findOneSpy.mockRestore();
      findOneAndUpdateSpy.mockRestore();
      deleteManySpy.mockRestore();
    },
  };
}

function makeNotionJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Notion 2025-09-03 backend integration & multi-data-source support', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('encrypts and decrypts Notion integration tokens using AES-256-GCM', () => {
    const jwtSecret = 'test-super-secret-jwt-key-1234567890';
    const rawToken = 'ntn_secret_token_for_unit_test_12345';
    const encrypted = encryptSecret(rawToken, jwtSecret);

    expect(encrypted).not.toContain(rawToken);
    expect(encrypted.split(':')).toHaveLength(3);
    expect(decryptSecret(encrypted, jwtSecret)).toBe(rawToken);
    expect(() => decryptSecret(encrypted, 'wrong-jwt-secret')).toThrow();
  });

  it('validates Notion API version 2025-09-03 and trade schema requirements', () => {
    expect(NOTION_API_VERSION).toBe('2025-09-03');

    expect(
      validateBudgetoTradeSchema({
        Symbol: { id: '1', name: 'Symbol', type: 'title' },
        'Net P&L': { id: '2', name: 'Net P&L', type: 'formula' },
      }).valid
    ).toBe(true);

    const missingCols = validateBudgetoTradeSchema({
      Description: { id: '1', name: 'Description', type: 'rich_text' },
    });
    expect(missingCols.valid).toBe(false);
    expect(missingCols.missing.length).toBe(2);
  });

  it('auto-selects single data source, queries data_sources endpoint, pushes with data_source_id, and never leaks token', async () => {
    const dbStore = installInMemoryNotionConfigStore();
    const env = makeTestEnv();
    const accessToken = signAccessToken(
      { sub: 'user-single', email: 'trader@example.com' },
      env.jwtSecret
    );

    const dbUuid = '11111111-1111-4111-8111-111111111111';
    const dsUuid = '22222222-2222-4222-8222-222222222222';
    const notionRequests: { url: string; version: string | null; body?: string }[] = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers = new Headers(init?.headers);
      notionRequests.push({
        url,
        version: headers.get('Notion-Version'),
        body: typeof init?.body === 'string' ? init.body : undefined,
      });

      if (url === `https://api.notion.com/v1/databases/${dbUuid}`) {
        return makeNotionJsonResponse(200, {
          id: dbUuid,
          title: [{ plain_text: 'Main Trade Journal' }],
          data_sources: [{ id: dsUuid, name: 'Equities Ledger' }],
        });
      }

      if (url === `https://api.notion.com/v1/data_sources/${dsUuid}`) {
        return makeNotionJsonResponse(200, {
          id: dsUuid,
          name: 'Equities Ledger',
          properties: {
            Symbol: { id: 'title', name: 'Symbol', type: 'title' },
            'P&L': { id: 'pnl', name: 'P&L', type: 'number' },
            Date: { id: 'date', name: 'Date', type: 'date' },
            Side: { id: 'side', name: 'Side', type: 'select' },
          },
        });
      }

      if (url === `https://api.notion.com/v1/data_sources/${dsUuid}/query`) {
        return makeNotionJsonResponse(200, {
          results: [
            {
              id: 'page-111',
              archived: false,
              in_trash: false,
              created_time: '2026-12-08T08:00:00Z',
              properties: {
                Symbol: { type: 'title', title: [{ plain_text: 'INFY' }] },
                'P&L': { type: 'number', number: 1250 },
                Date: { type: 'date', date: { start: '2026-12-08' } },
                Side: { type: 'select', select: { name: 'Buy' } },
              },
            },
            {
              id: 'page-trashed-222',
              in_trash: true,
              created_time: '2026-12-08T09:00:00Z',
              properties: {
                Symbol: { type: 'title', title: [{ plain_text: 'DELETED_ROW' }] },
                'P&L': { type: 'number', number: 999 },
              },
            },
          ],
          has_more: false,
          next_cursor: null,
        });
      }

      if (url === 'https://api.notion.com/v1/pages') {
        return makeNotionJsonResponse(200, { id: 'created-page-999' });
      }

      return makeNotionJsonResponse(404, { message: 'Unexpected Notion endpoint' });
    };

    const app = express();
    app.use(express.json());
    app.use('/api/notion', createNotionRouter(env, { fetcher: mockFetch }));

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${port}/api/notion`;
      const authHeaders = {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      };

      const unauth = await fetch(`${base}/status`);
      expect(unauth.status).toBe(401);

      const secretToken = 'ntn_live_secret_do_not_expose';
      const connectRes = await fetch(`${base}/connect`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          token: secretToken,
          databaseId: '11111111111141118111111111111111',
        }),
      });
      expect(connectRes.status).toBe(200);
      const connectText = await connectRes.text();
      expect(connectText).not.toContain(secretToken);
      const connectJson = JSON.parse(connectText);
      expect(connectJson).toMatchObject({
        connected: true,
        requiresSelection: false,
        hasSavedToken: true,
        databaseId: dbUuid,
        databaseTitle: 'Main Trade Journal',
        dataSourceId: dsUuid,
        dataSourceName: 'Equities Ledger',
      });
      expect(connectJson.encryptedToken).toBeUndefined();

      const stored = dbStore.store.get('user-single');
      expect(stored?.encryptedToken).toBeDefined();
      expect(stored?.encryptedToken).not.toContain(secretToken);

      const pullRes = await fetch(`${base}/pull`, {
        method: 'POST',
        headers: authHeaders,
      });
      expect(pullRes.status).toBe(200);
      const pullJson = await pullRes.json();
      expect(pullJson.trades).toHaveLength(1);
      expect(pullJson.trades[0]).toMatchObject({
        symbol: 'INFY',
        realizedPnlPaise: 125_000,
        side: 'buy',
      });

      const pushRes = await fetch(`${base}/push`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          trade: {
            id: 'local-1',
            date: '2026-12-08',
            instrument: 'stock',
            symbol: 'TCS',
            side: 'buy',
            quantity: 5,
            entryPricePaise: 400_000,
            exitPricePaise: 410_000,
            chargesPaise: 100,
            realizedPnlPaise: 49_900,
            tag: 'swing',
            createdAt: '2026-12-08T10:00:00Z',
          },
        }),
      });
      expect(pushRes.status).toBe(200);
      const pushJson = await pushRes.json();
      expect(pushJson.created).toEqual([
        { localId: 'local-1', notionPageId: 'created-page-999' },
      ]);

      expect(notionRequests.length).toBeGreaterThanOrEqual(4);
      for (const req of notionRequests) {
        expect(req.version).toBe('2025-09-03');
      }
      const createPageReq = notionRequests.find((r) =>
        r.url.endsWith('/v1/pages')
      );
      expect(JSON.parse(createPageReq!.body!).parent).toEqual({
        type: 'data_source_id',
        data_source_id: dsUuid,
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      dbStore.restore();
    }
  });

  it('prompts selection on multi-data-source DB, rejects invalid schema, and switches to chosen data source', async () => {
    const dbStore = installInMemoryNotionConfigStore();
    const env = makeTestEnv();
    const accessToken = signAccessToken(
      { sub: 'user-multi', email: 'multi@example.com' },
      env.jwtSecret
    );

    const dbUuid = '33333333-3333-4333-8333-333333333333';
    const dsNotes = '44444444-4444-4444-8444-444444444444';
    const dsTrades = '55555555-5555-4555-8555-555555555555';
    const notionUrlsCalled: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      notionUrlsCalled.push(url);

      if (url === `https://api.notion.com/v1/databases/${dbUuid}`) {
        return makeNotionJsonResponse(200, {
          id: dbUuid,
          title: [{ plain_text: 'Multi-Source Workspace DB' }],
          data_sources: [
            { id: dsNotes, name: 'General Research Notes' },
            { id: dsTrades, name: 'F&O Executed Trades' },
          ],
        });
      }

      if (url === `https://api.notion.com/v1/data_sources/${dsNotes}`) {
        return makeNotionJsonResponse(200, {
          id: dsNotes,
          name: 'General Research Notes',
          properties: {
            Topic: { id: 'title', name: 'Topic', type: 'title' },
            Summary: { id: 'sum', name: 'Summary', type: 'rich_text' },
          },
        });
      }

      if (url === `https://api.notion.com/v1/data_sources/${dsTrades}`) {
        return makeNotionJsonResponse(200, {
          id: dsTrades,
          name: 'F&O Executed Trades',
          properties: {
            Trade: { id: 'title', name: 'Trade', type: 'title' },
            'Entry Price': { id: 'ep', name: 'Entry Price', type: 'number' },
            'Exit Price': { id: 'xp', name: 'Exit Price', type: 'number' },
            Instrument: { id: 'inst', name: 'Instrument', type: 'select' },
          },
        });
      }

      if (url === `https://api.notion.com/v1/data_sources/${dsTrades}/query`) {
        return makeNotionJsonResponse(200, {
          results: [
            {
              id: 'fno-page-1',
              properties: {
                Trade: { type: 'title', title: [{ plain_text: 'NIFTY 24500 CE' }] },
                'Entry Price': { type: 'number', number: 100 },
                'Exit Price': { type: 'number', number: 140 },
                Instrument: { type: 'select', select: { name: 'F&O' } },
              },
            },
          ],
          has_more: false,
        });
      }

      return makeNotionJsonResponse(404, { message: 'Unexpected Notion endpoint' });
    };

    const app = express();
    app.use(express.json());
    app.use('/api/notion', createNotionRouter(env, { fetcher: mockFetch }));

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const { port } = server.address() as AddressInfo;
      const base = `http://127.0.0.1:${port}/api/notion`;
      const authHeaders = {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      };

      const connectRes = await fetch(`${base}/connect`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          token: 'ntn_multi_secret',
          databaseId: dbUuid,
        }),
      });
      expect(connectRes.status).toBe(200);
      const connectJson = await connectRes.json();
      expect(connectJson.connected).toBe(false);
      expect(connectJson.requiresSelection).toBe(true);
      expect(connectJson.dataSources).toEqual([
        { id: dsNotes, name: 'General Research Notes' },
        { id: dsTrades, name: 'F&O Executed Trades' },
      ]);

      // Pulling before choosing a data source yields 409 Conflict
      const pullBeforeSelect = await fetch(`${base}/pull`, {
        method: 'POST',
        headers: authHeaders,
      });
      expect(pullBeforeSelect.status).toBe(409);

      // Selecting incompatible data source fails schema validation (400)
      const invalidSelectRes = await fetch(`${base}/select-data-source`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ dataSourceId: dsNotes }),
      });
      expect(invalidSelectRes.status).toBe(400);
      const invalidBody = await invalidSelectRes.json();
      expect(invalidBody.missing.length).toBeGreaterThan(0);

      // Selecting valid trades data source completes connection
      const validSelectRes = await fetch(`${base}/select-data-source`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ dataSourceId: dsTrades }),
      });
      expect(validSelectRes.status).toBe(200);
      const validJson = await validSelectRes.json();
      expect(validJson).toMatchObject({
        connected: true,
        requiresSelection: false,
        dataSourceId: dsTrades,
        dataSourceName: 'F&O Executed Trades',
      });

      const pullRes = await fetch(`${base}/pull`, {
        method: 'POST',
        headers: authHeaders,
      });
      expect(pullRes.status).toBe(200);
      const pullJson = await pullRes.json();
      expect(pullJson.trades).toHaveLength(1);
      expect(pullJson.trades[0]).toMatchObject({
        symbol: 'NIFTY 24500 CE',
        instrument: 'fno',
        realizedPnlPaise: 4_000,
      });

      expect(notionUrlsCalled).toContain(
        `https://api.notion.com/v1/data_sources/${dsTrades}/query`
      );

      const disconnectRes = await fetch(`${base}/disconnect`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      expect(disconnectRes.status).toBe(200);
      expect(dbStore.store.has('user-multi')).toBe(false);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      dbStore.restore();
    }
  });
});
