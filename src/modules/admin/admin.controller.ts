import type { Request, Response } from 'express';
import {
  ASSIGNABLE_ROLES,
  type AssignableRole,
} from './admin.model.ts';
import { listUsers, updateUserRole } from './admin.service.ts';

export const getAllUsers = async (_req: Request, res: Response) => {
  try {
    res.json({ data: await listUsers() });
  } catch (error) {
    console.error('Could not list users', error);
    res.status(500).json({ error: 'Could not load users. Please try again.' });
  }
};

export const changeUserRole = async (req: Request, res: Response) => {
  const { id } = req.params;
  const role = req.body?.role;

  if (typeof id !== 'string') {
    res.status(400).json({ error: 'Invalid user id.' });
    return;
  }

  if (
    typeof role !== 'string' ||
    !ASSIGNABLE_ROLES.includes(role as AssignableRole)
  ) {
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
