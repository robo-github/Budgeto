import { Response, Router } from 'express';
import { z } from 'zod';

import { ServerEnv } from '../config/env';
import {
  AuthenticatedRequest,
  createRequireAuth,
  marketRateLimiter,
} from '../middleware/auth';
import {
  IUserNotionConfig,
  UserNotionConfigModel,
} from '../models/UserNotionConfig';
import {
  createNotionTradePage,
  extractNotionId,
  getNotionDatabase,
  getNotionDataSourceSchema,
  MappedTradeEntry,
  NotionPropertySchema,
  queryNotionDataSourceTrades,
  validateBudgetoTradeSchema,
} from '../services/notion';
import { asyncHandler } from '../utils/asyncHandler';
import { decryptSecret, encryptSecret } from '../utils/secretCrypto';

const connectSchema = z.object({
  token: z.string().trim().max(512).optional(),
  databaseId: z.string().trim().min(1).max(512),
  dataSourceId: z.string().trim().max(200).optional(),
  autoSync: z.boolean().optional(),
});

const selectDataSourceSchema = z.object({
  dataSourceId: z.string().trim().min(1).max(200),
  autoSync: z.boolean().optional(),
});

const preferencesSchema = z.object({
  autoSync: z.boolean(),
});

const tradePayloadSchema = z.object({
  id: z.string().min(1).max(120),
  date: z.string().min(1).max(32),
  instrument: z.enum(['stock', 'fno', 'crypto', 'other']),
  symbol: z.string().min(1).max(40),
  side: z.enum(['buy', 'sell']),
  quantity: z.number().positive(),
  entryPricePaise: z.number().min(0),
  exitPricePaise: z.number().min(0),
  chargesPaise: z.number().min(0),
  realizedPnlPaise: z.number(),
  tag: z.enum(['intraday', 'swing', 'long_term']),
  notes: z.string().max(1800).optional(),
  createdAt: z.string().min(1).max(64),
});

const pushTradesSchema = z
  .object({
    trade: tradePayloadSchema.optional(),
    trades: z.array(tradePayloadSchema).max(25).optional(),
  })
  .refine((d) => Boolean(d.trade || (d.trades && d.trades.length > 0)), {
    message: 'At least one trade is required',
  });

function sanitizeConfigResponse(doc: IUserNotionConfig | null, hasEnvToken: boolean) {
  if (!doc) {
    return {
      connected: false,
      requiresSelection: false,
      hasSavedToken: hasEnvToken,
      databaseId: null,
      databaseTitle: null,
      dataSourceId: null,
      dataSourceName: null,
      dataSources: [],
      detectedColumns: [],
      autoSync: true,
    };
  }

  return {
    connected: Boolean(doc.dataSourceId),
    requiresSelection: !doc.dataSourceId && doc.dataSources.length > 1,
    hasSavedToken: hasEnvToken || Boolean(doc.databaseId),
    databaseId: doc.databaseId,
    databaseTitle: doc.databaseTitle,
    dataSourceId: doc.dataSourceId ?? null,
    dataSourceName: doc.dataSourceName ?? null,
    dataSources: doc.dataSources,
    detectedColumns: doc.detectedColumns,
    autoSync: doc.autoSync,
  };
}

function resolveUserNotionToken(
  doc: IUserNotionConfig | null,
  env: ServerEnv
): string | null {
  if (doc?.encryptedToken) {
    try {
      return decryptSecret(doc.encryptedToken, env.jwtSecret);
    } catch {
      return null;
    }
  }
  return env.notionToken?.trim() || null;
}

export function createNotionRouter(
  env: ServerEnv,
  deps?: { fetcher?: typeof fetch }
): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env.jwtSecret);
  const fetcher = deps?.fetcher;

  router.use(requireAuth);
  router.use(marketRateLimiter);

  router.get(
    '/status',
    asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
      const doc = await UserNotionConfigModel.findOne({ userId: req.userId });
      res.json(sanitizeConfigResponse(doc, Boolean(env.notionToken)));
    })
  );

  router.post(
    '/connect',
    asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
      const parsed = connectSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ??
            'Valid Notion database ID or URL is required.',
        });
        return;
      }

      const existing = await UserNotionConfigModel.findOne({
        userId: req.userId,
      }).select('+encryptedToken');

      const submittedToken = parsed.data.token?.trim();
      const resolvedToken =
        submittedToken || resolveUserNotionToken(existing, env);

      if (!resolvedToken) {
        res.status(400).json({
          error: 'Enter your Notion Internal Integration Token.',
        });
        return;
      }

      const dbRes = await getNotionDatabase({
        token: resolvedToken,
        databaseIdOrUrl: parsed.data.databaseId,
        fetcher,
      });

      if (!dbRes.ok) {
        res.status(dbRes.statusCode).json({ error: dbRes.error });
        return;
      }

      const { databaseId, title, dataSources, legacyProperties } = dbRes.data;
      const encryptedToken = submittedToken
        ? encryptSecret(submittedToken, env.jwtSecret)
        : existing?.encryptedToken;
      const autoSync = parsed.data.autoSync ?? existing?.autoSync ?? true;

      let chosen =
        parsed.data.dataSourceId
          ? dataSources.find(
              (ds) =>
                ds.id === (extractNotionId(parsed.data.dataSourceId!) ?? parsed.data.dataSourceId)
            )
          : dataSources.length === 1
            ? dataSources[0]
            : undefined;

      // Multiple data sources found and user has not selected one yet
      if (!chosen && dataSources.length > 1) {
        const pendingDoc = await UserNotionConfigModel.findOneAndUpdate(
          { userId: req.userId },
          {
            $set: {
              ...(encryptedToken ? { encryptedToken } : {}),
              databaseId,
              databaseTitle: title,
              dataSources,
              autoSync,
            },
            $unset: { dataSourceId: '', dataSourceName: '' },
          },
          { upsert: true, new: true }
        );

        res.json(
          sanitizeConfigResponse(pendingDoc, Boolean(env.notionToken))
        );
        return;
      }

      if (!chosen) {
        res.status(400).json({
          error: 'Could not resolve the selected data source in this database.',
        });
        return;
      }

      let schemaProps: Record<string, NotionPropertySchema>;
      if (legacyProperties && chosen.id === databaseId) {
        schemaProps = legacyProperties;
      } else {
        const schemaRes = await getNotionDataSourceSchema({
          token: resolvedToken,
          dataSourceId: chosen.id,
          fetcher,
        });
        if (!schemaRes.ok) {
          res.status(schemaRes.statusCode).json({ error: schemaRes.error });
          return;
        }
        schemaProps = schemaRes.data.properties;
      }

      const validation = validateBudgetoTradeSchema(schemaProps);
      if (!validation.valid) {
        res.status(400).json({
          error: validation.error,
          missing: validation.missing,
          dataSources,
        });
        return;
      }

      const savedDoc = await UserNotionConfigModel.findOneAndUpdate(
        { userId: req.userId },
        {
          $set: {
            ...(encryptedToken ? { encryptedToken } : {}),
            databaseId,
            databaseTitle: title,
            dataSourceId: chosen.id,
            dataSourceName: chosen.name,
            dataSources,
            detectedColumns: validation.detectedColumns,
            autoSync,
          },
        },
        { upsert: true, new: true }
      );

      res.json(sanitizeConfigResponse(savedDoc, Boolean(env.notionToken)));
    })
  );

  router.post(
    '/select-data-source',
    asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
      const parsed = selectDataSourceSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid dataSourceId is required.' });
        return;
      }

      const existing = await UserNotionConfigModel.findOne({
        userId: req.userId,
      }).select('+encryptedToken');

      if (!existing) {
        res.status(404).json({
          error: 'Connect a Notion database first before choosing a data source.',
        });
        return;
      }

      const resolvedToken = resolveUserNotionToken(existing, env);
      if (!resolvedToken) {
        res.status(400).json({
          error: 'Notion integration token is missing. Reconnect with your token.',
        });
        return;
      }

      const normalizedDsId =
        extractNotionId(parsed.data.dataSourceId) ?? parsed.data.dataSourceId;
      const ref = existing.dataSources.find((d) => d.id === normalizedDsId);
      if (!ref) {
        res.status(400).json({
          error: 'Selected data source does not belong to the connected database.',
        });
        return;
      }

      const schemaRes = await getNotionDataSourceSchema({
        token: resolvedToken,
        dataSourceId: ref.id,
        fetcher,
      });
      if (!schemaRes.ok) {
        res.status(schemaRes.statusCode).json({ error: schemaRes.error });
        return;
      }

      const validation = validateBudgetoTradeSchema(schemaRes.data.properties);
      if (!validation.valid) {
        res.status(400).json({
          error: validation.error,
          missing: validation.missing,
          dataSources: existing.dataSources,
        });
        return;
      }

      existing.dataSourceId = ref.id;
      existing.dataSourceName = ref.name || schemaRes.data.name;
      existing.detectedColumns = validation.detectedColumns;
      if (parsed.data.autoSync !== undefined) {
        existing.autoSync = parsed.data.autoSync;
      }
      await existing.save();

      res.json(sanitizeConfigResponse(existing, Boolean(env.notionToken)));
    })
  );

  router.patch(
    '/preferences',
    asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
      const parsed = preferencesSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid Notion sync preference.' });
        return;
      }

      const updated = await UserNotionConfigModel.findOneAndUpdate(
        { userId: req.userId },
        { $set: { autoSync: parsed.data.autoSync } },
        { new: true }
      );
      if (!updated) {
        res.status(404).json({ error: 'Notion Trade Journal is not connected.' });
        return;
      }

      res.json(sanitizeConfigResponse(updated, Boolean(env.notionToken)));
    })
  );

  router.post(
    '/pull',
    asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
      const existing = await UserNotionConfigModel.findOne({
        userId: req.userId,
      }).select('+encryptedToken');

      if (!existing) {
        res.status(404).json({ error: 'Notion Trade Journal is not connected.' });
        return;
      }
      if (!existing.dataSourceId) {
        res.status(409).json({
          error: 'Select which Notion data source to sync first.',
          requiresSelection: true,
          dataSources: existing.dataSources,
        });
        return;
      }

      const resolvedToken = resolveUserNotionToken(existing, env);
      if (!resolvedToken) {
        res.status(400).json({
          error: 'Notion integration token missing. Reconnect in settings.',
        });
        return;
      }

      const queryRes = await queryNotionDataSourceTrades({
        token: resolvedToken,
        dataSourceId: existing.dataSourceId,
        fetcher,
      });

      if (!queryRes.ok) {
        res.status(queryRes.statusCode).json({ error: queryRes.error });
        return;
      }

      res.json(queryRes.data);
    })
  );

  router.post(
    '/push',
    asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
      const parsed = pushTradesSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid trade payload is required.' });
        return;
      }

      const existing = await UserNotionConfigModel.findOne({
        userId: req.userId,
      }).select('+encryptedToken');

      if (!existing) {
        res.status(404).json({ error: 'Notion Trade Journal is not connected.' });
        return;
      }
      if (!existing.dataSourceId) {
        res.status(409).json({
          error: 'Select which Notion data source to sync first.',
          requiresSelection: true,
          dataSources: existing.dataSources,
        });
        return;
      }

      const resolvedToken = resolveUserNotionToken(existing, env);
      if (!resolvedToken) {
        res.status(400).json({
          error: 'Notion integration token missing. Reconnect in settings.',
        });
        return;
      }

      const schemaRes = await getNotionDataSourceSchema({
        token: resolvedToken,
        dataSourceId: existing.dataSourceId,
        fetcher,
      });
      if (!schemaRes.ok) {
        res.status(schemaRes.statusCode).json({ error: schemaRes.error });
        return;
      }

      const validation = validateBudgetoTradeSchema(schemaRes.data.properties);
      if (!validation.valid) {
        res.status(400).json({
          error: validation.error,
          missing: validation.missing,
        });
        return;
      }

      const inputTrades: MappedTradeEntry[] = parsed.data.trade
        ? [parsed.data.trade]
        : (parsed.data.trades ?? []);

      const created: { localId: string; notionPageId: string }[] = [];
      for (const trade of inputTrades) {
        const pushRes = await createNotionTradePage({
          token: resolvedToken,
          dataSourceId: existing.dataSourceId,
          trade,
          schema: schemaRes.data.properties,
          fetcher,
        });
        if (!pushRes.ok) {
          res.status(pushRes.statusCode).json({ error: pushRes.error });
          return;
        }
        created.push({
          localId: trade.id,
          notionPageId: pushRes.data.notionPageId,
        });
      }

      res.json({ created });
    })
  );

  router.delete(
    '/disconnect',
    asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
      await UserNotionConfigModel.deleteMany({ userId: req.userId });
      res.json({ ok: true });
    })
  );

  return router;
}
