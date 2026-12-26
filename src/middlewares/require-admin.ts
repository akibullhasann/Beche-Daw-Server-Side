import 'dotenv/config';
import { ObjectId } from 'mongodb';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../config/db.ts';

const authUrl = (
  process.env.BETTER_AUTH_URL ||
  process.env.CLIENT_HOST_URL ||
  'http://localhost:3000'
).trim().replace(/\/+$/, '');

const jwks = createRemoteJWKSet(new URL(`${authUrl}/api/auth/jwks`));

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: authUrl,
      audience: authUrl,
    });

    if (payload.role !== 'admin' || typeof payload.sub !== 'string') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    // The token can be a few minutes old, so check the real user record too.
    const admin = await db.collection('users').findOne({
      _id: new ObjectId(payload.sub),
      role: 'admin',
      isBanned: { $ne: true },
    });
    if (!admin) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    res.locals.admin = { id: payload.sub };
    next();
  } catch (error) {
    console.error('Admin JWT verification failed', error);
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}
