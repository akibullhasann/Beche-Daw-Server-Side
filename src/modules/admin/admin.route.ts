import express, { Router } from 'express';
import { requireAdmin } from '../../middlewares/require-admin.ts';
import { changeUserRole, getAllUsers } from './admin.controller.ts';

export const adminRouter = Router();

adminRouter.use(requireAdmin);
adminRouter.use(express.json());

adminRouter.get('/users', getAllUsers);
adminRouter.patch('/users/:id', changeUserRole);
