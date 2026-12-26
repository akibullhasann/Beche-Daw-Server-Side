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

// Makes a middleware that lets in sellers with one of these statuses.
const requireSeller = (...statuses: string[]) => async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  // 1) Read Bearer token from Authorization header.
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
    // 2) Verify JWT using BetterAuth JWKS (proves who the user is).
    const { payload } = await jwtVerify(token, jwks, {
      issuer: authUrl,
      audience: authUrl,
    });

    if (typeof payload.sub !== 'string' || !ObjectId.isValid(payload.sub)) {
      res.status(401).json({ error: 'Invalid token' });
      return;
    }

    // 3) Check real user record in MongoDB (fresh role + sellerStatus).
    const user = await db.collection('users').findOne(
      { _id: new ObjectId(payload.sub) },
      { projection: { role: 1, sellerStatus: 1, isBanned: 1 } }
    );

    if (!user) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (user.isBanned) {
      res.status(403).json({ error: 'Your account is banned.' });
      return;
    }

    if (user.role !== 'seller' || !statuses.includes(user.sellerStatus)) {
      res.status(403).json({ error: 'Only approved sellers can perform this action.' });
      return;
    }

    // 4) Pass trusted seller id to the controller.
    res.locals.seller = { id: payload.sub };
    next();
  } catch (error) {
    console.error('Seller JWT verification failed', error);
    res.status(401).json({ error: 'Invalid or expired token' });
  }
};

export const requireApprovedSeller = requireSeller('approved');
// A suspended seller can still see their sales and ship orders that are already paid.
export const requireSellerWithOrders = requireSeller('approved', 'suspended');
