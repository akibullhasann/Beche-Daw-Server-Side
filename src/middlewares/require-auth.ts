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

// Verifies the BetterAuth JWT and checks the user still exists in MongoDB.
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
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

    if (typeof payload.sub !== 'string' || !ObjectId.isValid(payload.sub)) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }

    const user = await db.collection('users').findOne(
      { _id: new ObjectId(payload.sub) },
      { projection: { isBanned: 1 } }
    );
    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (user.isBanned) {
      res.status(403).json({ error: 'Your account is banned.' });
      return;
    }

    res.locals.user = { id: payload.sub };
    next();
  } catch (error) {
    console.error('User JWT verification failed', error);
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}
