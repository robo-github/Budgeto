import { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';

export interface AuthTokenPayload {
  sub: string;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  userId?: string;
  userEmail?: string;
}

export function signAccessToken(
  payload: AuthTokenPayload,
  secret: string
): string {
  return jwt.sign(payload, secret, { expiresIn: '30d' });
}

export function verifyAccessToken(
  token: string,
  secret: string
): AuthTokenPayload {
  const decoded = jwt.verify(token, secret);
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.email !== 'string'
  ) {
    throw new Error('Invalid token payload');
  }
  return { sub: decoded.sub, email: decoded.email };
}

export function createRequireAuth(jwtSecret: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Missing bearer token' });
      return;
    }

    try {
      const payload = verifyAccessToken(token, jwtSecret);
      req.userId = payload.sub;
      req.userEmail = payload.email;
      next();
    } catch {
      res.status(401).json({ error: 'Session expired or invalid token' });
    }
  };
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 15,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please wait 15 minutes.' },
});

export const passwordResetRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many password reset or change attempts, please wait 15 minutes.' },
});

export const marketRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many market quote requests, please slow down.' },
});
