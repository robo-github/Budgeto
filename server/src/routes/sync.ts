import { Response, Router } from 'express';
import { z } from 'zod';

import { ServerEnv } from '../config/env';
import { AuthenticatedRequest, createRequireAuth } from '../middleware/auth';
import { UserSnapshotModel } from '../models/UserSnapshot';
import { asyncHandler } from '../utils/asyncHandler';

export const snapshotPayloadSchema = z.object({
  version: z.number().int().positive(),
  exportedAt: z.string().min(1),
  settings: z
    .object({
      userName: z.string().min(1),
      currency: z.literal('INR'),
    })
    .passthrough(),
  buckets: z.array(z.unknown()),
  categories: z.array(z.unknown()),
  incomeStreams: z.array(z.unknown()),
  incomes: z.array(z.unknown()),
  expenses: z.array(z.unknown()),
  bucketTransfers: z.array(z.unknown()).optional().default([]),
  goals: z.array(z.unknown()),
  goalContributions: z.array(z.unknown()).optional().default([]),
  recurringExpenses: z.array(z.unknown()).optional().default([]),
  loans: z.array(z.unknown()).optional().default([]),
  trades: z.array(z.unknown()).optional().default([]),
  holdings: z.array(z.unknown()).optional().default([]),
});

export function createSyncRouter(env: ServerEnv): Router {
  const router = Router();
  const requireAuth = createRequireAuth(env.jwtSecret);

  router.get(
    '/snapshot',
    requireAuth,
    asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
      const doc = await UserSnapshotModel.findOne({ userId: req.userId });
      if (!doc) {
        res.json({
          hasSnapshot: false,
          snapshot: null,
          syncedAt: null,
        });
        return;
      }

      res.json({
        hasSnapshot: true,
        snapshot: doc.snapshot,
        syncedAt: doc.updatedAt.toISOString(),
      });
    })
  );

  router.put(
    '/snapshot',
    requireAuth,
    asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
      const parsed = snapshotPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'Invalid Budgeto snapshot payload',
        });
        return;
      }

      const updated = await UserSnapshotModel.findOneAndUpdate(
        { userId: req.userId },
        {
          $set: {
            version: parsed.data.version,
            clientExportedAt: parsed.data.exportedAt,
            snapshot: parsed.data,
          },
        },
        { upsert: true, new: true }
      );

      res.json({
        syncedAt: updated.updatedAt.toISOString(),
        version: updated.version,
      });
    })
  );

  return router;
}
