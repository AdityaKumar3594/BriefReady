// ADR-0003: Backend-enforced workspace roles
// Every workspace-scoped route must call this middleware.

import { Response, NextFunction } from 'express';
import { Workspace } from '../models/Workspace.js';
import { AuthRequest } from './auth.js';
import mongoose from 'mongoose';

export type RequiredRole = 'owner' | 'editor' | 'viewer';

export interface WorkspaceRequest extends AuthRequest {
  workspaceId?: string;
  memberRole?: string;
}

const ROLE_HIERARCHY: Record<RequiredRole, number> = {
  owner: 3,
  editor: 2,
  viewer: 1,
};

export function requireWorkspaceRole(minimumRole: RequiredRole) {
  return async (req: WorkspaceRequest, res: Response, next: NextFunction): Promise<void> => {
    const workspaceId = req.params.workspaceId || req.body?.workspaceId;

    if (!workspaceId || !mongoose.Types.ObjectId.isValid(workspaceId)) {
      res.status(400).json({ error: 'Invalid workspace ID' });
      return;
    }

    if (!req.userId) {
      res.status(401).json({ error: 'Unauthenticated' });
      return;
    }

    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      // Non-disclosing: return 403 instead of 404 to avoid cross-workspace enumeration
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const member = workspace.members.find(
      (m) => m.userId.toString() === req.userId && m.status === 'active'
    );

    if (!member) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const memberLevel = ROLE_HIERARCHY[member.role as RequiredRole] ?? 0;
    const requiredLevel = ROLE_HIERARCHY[minimumRole];

    if (memberLevel < requiredLevel) {
      res.status(403).json({ error: `Requires ${minimumRole} role or higher` });
      return;
    }

    req.workspaceId = workspaceId;
    req.memberRole = member.role;
    next();
  };
}
