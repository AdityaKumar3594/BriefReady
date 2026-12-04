import { Router, Response } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Workspace } from '../models/Workspace.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { requireWorkspaceRole, WorkspaceRequest } from '../middleware/workspaceAccess.js';

const router = Router();

const createWorkspaceSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(['personal', 'team']),
});

const updateConsentSchema = z.object({
  enabled: z.boolean(),
  consentVersion: z.string().optional(),
});

// Get all workspaces for current user
router.get('/', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const workspaces = await Workspace.find({
      'members.userId': req.userId,
      'members.status': 'active',
    }).select('-members.userId._id');

    res.json({ workspaces });
  } catch (error) {
    console.error('Get workspaces error:', error);
    res.status(500).json({ error: 'Failed to fetch workspaces' });
  }
});

// Create new workspace
router.post('/', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, type } = createWorkspaceSchema.parse(req.body);

    const workspace = await Workspace.create({
      name,
      type,
      ownerUserId: req.userId,
      members: [
        {
          userId: req.userId,
          role: 'owner',
          status: 'active',
          joinedAt: new Date(),
        },
      ],
    });

    await AuditEvent.create({
      workspaceId: workspace._id,
      actorUserId: req.userId,
      eventType: 'workspace.created',
      targetType: 'workspace',
      targetId: workspace._id,
    });

    res.status(201).json({ workspace });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    console.error('Create workspace error:', error);
    res.status(500).json({ error: 'Failed to create workspace' });
  }
});

// Get workspace by ID
router.get('/:workspaceId', requireAuth, requireWorkspaceRole('viewer'), async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = await Workspace.findById(req.workspaceId);
    res.json({ workspace });
  } catch (error) {
    console.error('Get workspace error:', error);
    res.status(500).json({ error: 'Failed to fetch workspace' });
  }
});

// Update workspace AI consent
router.patch('/:workspaceId/ai-consent', requireAuth, requireWorkspaceRole('owner'), async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const { enabled, consentVersion } = updateConsentSchema.parse(req.body);

    const workspace = await Workspace.findById(req.workspaceId);
    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    workspace.aiProcessingConsent = {
      enabled,
      consentVersion: consentVersion || 'v1.0',
      acceptedByUserId: enabled ? new mongoose.Types.ObjectId(req.userId) : undefined,
      acceptedAt: enabled ? new Date() : undefined,
    };

    await workspace.save();

    await AuditEvent.create({
      workspaceId: workspace._id,
      actorUserId: req.userId,
      eventType: enabled ? 'ai_consent.enabled' : 'ai_consent.disabled',
      targetType: 'workspace',
      targetId: workspace._id,
    });

    res.json({ workspace });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    console.error('Update consent error:', error);
    res.status(500).json({ error: 'Failed to update consent' });
  }
});

export default router;
