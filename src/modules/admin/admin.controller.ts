import type { Request, Response } from 'express';
import {
  ASSIGNABLE_ROLES,
  SELLER_STATUSES,
  type AssignableRole,
  type SellerStatus,
} from './admin.model.ts';
import {
  listUsers,
  loadUserDetails,
  updateSellerStatus,
  updateUserRole,
} from './admin.service.ts';

export const getAllUsers = async (_req: Request, res: Response) => {
  try {
    res.json({ data: await listUsers() });
  } catch (error) {
    console.error('Could not list users', error);
    res.status(500).json({ error: 'Could not load users. Please try again.' });
  }
};

export const getUserDetails = async (req: Request, res: Response) => {
  try {
    const details = await loadUserDetails(String(req.params.id));
    if (!details) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ data: details });
  } catch (error) {
    console.error('Could not load user details', error);
    res.status(500).json({ error: 'Could not load the details. Please try again.' });
  }
};

export const changeUserRole = async (req: Request, res: Response) => {
  const { id } = req.params;
  const role = req.body?.role;
  const sellerStatus = req.body?.sellerStatus;

  if (typeof id !== 'string') {
    res.status(400).json({ error: 'Invalid user id.' });
    return;
  }

  const hasRole = typeof role === 'string';
  const hasSellerStatus = typeof sellerStatus === 'string';
  if (hasRole === hasSellerStatus) {
    res.status(400).json({ error: 'Provide either role or sellerStatus.' });
    return;
  }

  if (hasSellerStatus) {
    if (!SELLER_STATUSES.includes(sellerStatus as SellerStatus)) {
      res.status(400).json({ error: 'Invalid seller status.' });
      return;
    }
    try {
      const updated = await updateSellerStatus(id, sellerStatus as SellerStatus);
      if (!updated) {
        res.status(404).json({ error: 'Seller not found.' });
        return;
      }
      res.json({ data: updated });
      return;
    } catch (error) {
      console.error('Could not update seller status', error);
      res.status(500).json({ error: 'Could not update seller status. Please try again.' });
      return;
    }
  }

  if (!ASSIGNABLE_ROLES.includes(role as AssignableRole)) {
    res.status(400).json({ error: 'Invalid role.' });
    return;
  }

  const adminId = (res.locals.admin as { id?: string } | undefined)?.id;
  if (id === adminId && role !== 'admin') {
    res.status(400).json({ error: 'You cannot remove your own admin role.' });
    return;
  }

  try {
    const updated = await updateUserRole(id, role as AssignableRole);
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ data: updated });
  } catch (error) {
    console.error('Could not update user role', error);
    res.status(500).json({ error: 'Could not update role. Please try again.' });
  }
};
