import bcrypt from 'bcryptjs';
import { Request, Response, Router } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { z } from 'zod';

import { ServerEnv } from '../config/env';
import {
  AuthenticatedRequest,
  authRateLimiter,
  createRequireAuth,
  passwordResetRateLimiter,
  signAccessToken,
} from '../middleware/auth';
import { UserModel, IUser } from '../models/User';
import { UserNotionConfigModel } from '../models/UserNotionConfig';
import { UserSnapshotModel } from '../models/UserSnapshot';
import { asyncHandler } from '../utils/asyncHandler';

const registerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z.string().min(1).max(128),
});

const googleLoginSchema = z.object({
  idToken: z.string().min(20).max(4096),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

function sanitizeUser(user: IUser) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    authProvider: user.authProvider,
  };
}

export function createAuthRouter(env: ServerEnv): Router {
  const router = Router();
  const googleClient = new OAuth2Client();
  const requireAuth = createRequireAuth(env.jwtSecret);

  router.post(
    '/register',
    authRateLimiter,
    asyncHandler(async (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid registration data',
      });
      return;
    }

    const { name, email, password } = parsed.data;
    const existing = await UserModel.findOne({ email });
    if (existing) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in.',
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const created = await UserModel.create({
      name,
      email,
      passwordHash,
      authProvider: 'email',
    });

    const token = signAccessToken(
      { sub: String(created._id), email: created.email },
      env.jwtSecret
    );
      res.status(201).json({
        token,
        user: sanitizeUser(created),
      });
    })
  );

  router.post(
    '/login',
    authRateLimiter,
    asyncHandler(async (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email and password are required' });
      return;
    }

    const { email, password } = parsed.data;
    const user = await UserModel.findOne({ email }).select('+passwordHash');
    if (!user || !user.passwordHash) {
      res.status(401).json({
        error: user
          ? 'This account uses Google Sign-In. Please tap Continue with Google.'
          : 'Invalid email or password',
      });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const token = signAccessToken(
      { sub: String(user._id), email: user.email },
      env.jwtSecret
    );
      res.json({
        token,
        user: sanitizeUser(user),
      });
    })
  );

  router.post(
    '/google',
    authRateLimiter,
    asyncHandler(async (req: Request, res: Response) => {
    if (env.googleClientIds.length === 0) {
      res.status(503).json({
        error: 'Google Sign-In is not configured on this server.',
      });
      return;
    }

    const parsed = googleLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing Google ID token' });
      return;
    }

    try {
      const ticket = await googleClient.verifyIdToken({
        idToken: parsed.data.idToken,
        audience: env.googleClientIds,
      });

      const payload = ticket.getPayload();
      if (!payload || !payload.email || !payload.email_verified) {
        res.status(401).json({
          error: 'Google account email must be verified.',
        });
        return;
      }

      const email = payload.email.toLowerCase().trim();
      const googleId = payload.sub;
      const name = payload.name?.trim() || email.split('@')[0] || 'User';
      const avatarUrl = payload.picture;

      let user = await UserModel.findOne({ $or: [{ googleId }, { email }] });
      if (!user) {
        user = await UserModel.create({
          name,
          email,
          googleId,
          avatarUrl,
          authProvider: 'google',
        });
      } else {
        user.googleId = user.googleId ?? googleId;
        user.avatarUrl = avatarUrl ?? user.avatarUrl;
        if (user.authProvider === 'email') {
          user.authProvider = 'both';
        }
        await user.save();
      }

      const token = signAccessToken(
        { sub: user.id, email: user.email },
        env.jwtSecret
      );
      res.json({
        token,
        user: sanitizeUser(user),
      });
    } catch {
      res.status(401).json({ error: 'Invalid or expired Google token' });
    }
  }));

  router.post(
    '/change-password',
    passwordResetRateLimiter,
    requireAuth,
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error:
            parsed.error.issues[0]?.message ??
            'Current and new password (min 8 chars) are required',
        });
        return;
      }

      const user = await UserModel.findById(req.userId).select('+passwordHash');
      if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      if (!user.passwordHash) {
        res.status(400).json({
          error: 'Google-only accounts do not have a password to change.',
        });
        return;
      }

      const valid = await bcrypt.compare(
        parsed.data.currentPassword,
        user.passwordHash
      );
      if (!valid) {
        res.status(401).json({ error: 'Current password is incorrect' });
        return;
      }

      user.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
      await user.save();

      res.json({ ok: true, message: 'Password updated successfully' });
    })
  );

  router.get(
    '/me',
    requireAuth,
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      const user = await UserModel.findById(req.userId);
      if (!user) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      res.json({ user: sanitizeUser(user) });
    })
  );

  router.delete(
    '/account',
    passwordResetRateLimiter,
    requireAuth,
    asyncHandler<AuthenticatedRequest>(async (req, res) => {
      if (!req.userId) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      await UserSnapshotModel.deleteMany({ userId: req.userId });
      await UserNotionConfigModel.deleteMany({ userId: req.userId });
      const deleted = await UserModel.findByIdAndDelete(req.userId);
      if (!deleted) {
        res.status(404).json({ error: 'Account not found' });
        return;
      }
      res.json({
        ok: true,
        message: 'Cloud account and synced data permanently deleted',
      });
    })
  );

  return router;
}
