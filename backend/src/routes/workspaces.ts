import { Router, Response } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Workspace } from '../models/Workspace.js';
import { User } from '../models/User.js';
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

// ─── Workspace member management ─────────────────────────────────────────────

const addMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(['editor', 'viewer']), // Owners can only be assigned via ownership transfer (not in MVP)
});

const updateMemberRoleSchema = z.object({
  role: z.enum(['editor', 'viewer']), // Owners cannot be demoted this way
});

// Add member by email (owner only)
router.post('/:workspaceId/members', requireAuth, requireWorkspaceRole('owner'), async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const { email, role } = addMemberSchema.parse(req.body);

    const workspace = await Workspace.findById(req.workspaceId);
    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    // Look up user by email
    const targetUser = await User.findOne({ email: email.toLowerCase(), deletedAt: { $exists: false } });
    if (!targetUser) {
      res.status(404).json({ error: 'No BriefReady account found for that email address' });
      return;
    }

    // Check if already a member
    const existingMember = workspace.members.find(
      (m) => m.userId.toString() === targetUser._id.toString()
    );
    if (existingMember && existingMember.status === 'active') {
      res.status(409).json({ error: 'User is already an active member of this workspace' });
      return;
    }

    if (existingMember) {
      // Re-activate a removed member
      existingMember.role = role;
      existingMember.status = 'active';
      existingMember.joinedAt = new Date();
    } else {
      workspace.members.push({
        userId: targetUser._id as mongoose.Types.ObjectId,
        role,
        status: 'active',
        joinedAt: new Date(),
      });
    }

    workspace.revision += 1;
    await workspace.save();

    await AuditEvent.create({
      workspaceId: workspace._id,
      actorUserId: req.userId,
      eventType: 'workspace.member_added',
      targetType: 'workspace_member',
      targetId: targetUser._id,
      changeMetadata: { email, role },
    });

    res.status(201).json({
      workspace,
      member: { userId: targetUser._id, email: targetUser.email, displayName: targetUser.displayName, role },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    console.error('Add member error:', error);
    res.status(500).json({ error: 'Failed to add member' });
  }
});

// Update member role (owner only)
router.patch('/:workspaceId/members/:userId', requireAuth, requireWorkspaceRole('owner'), async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const { role } = updateMemberRoleSchema.parse(req.body);
    const targetUserId = req.params.userId as string;

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }

    const workspace = await Workspace.findById(req.workspaceId);
    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    const member = workspace.members.find(
      (m) => m.userId.toString() === targetUserId && m.status === 'active'
    );
    if (!member) {
      res.status(404).json({ error: 'Active member not found' });
      return;
    }

    // Prevent demoting the workspace owner
    if (member.role === 'owner') {
      res.status(422).json({ error: 'Cannot change the role of the workspace owner. Transfer ownership first.' });
      return;
    }

    const previousRole = member.role;
    member.role = role;
    workspace.revision += 1;
    await workspace.save();

    await AuditEvent.create({
      workspaceId: workspace._id,
      actorUserId: req.userId,
      eventType: 'workspace.member_role_changed',
      targetType: 'workspace_member',
      targetId: new mongoose.Types.ObjectId(targetUserId),
      changeMetadata: { previousRole, newRole: role },
    });

    res.json({ workspace, member: { userId: targetUserId, role } });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    console.error('Update member role error:', error);
    res.status(500).json({ error: 'Failed to update member role' });
  }
});

// Remove member (owner only)
router.delete('/:workspaceId/members/:userId', requireAuth, requireWorkspaceRole('owner'), async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const targetUserId = req.params.userId as string;

    if (!mongoose.Types.ObjectId.isValid(targetUserId)) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }

    const workspace = await Workspace.findById(req.workspaceId);
    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    const member = workspace.members.find(
      (m) => m.userId.toString() === targetUserId && m.status === 'active'
    );
    if (!member) {
      res.status(404).json({ error: 'Active member not found' });
      return;
    }

    // Prevent removing the only owner (guard against workspace lock-out)
    if (member.role === 'owner') {
      const ownerCount = workspace.members.filter(
        (m) => m.role === 'owner' && m.status === 'active'
      ).length;
      if (ownerCount <= 1) {
        res.status(422).json({ error: 'Cannot remove the only workspace owner. Transfer ownership first.' });
        return;
      }
    }

    member.status = 'removed';
    workspace.revision += 1;
    await workspace.save();

    await AuditEvent.create({
      workspaceId: workspace._id,
      actorUserId: req.userId,
      eventType: 'workspace.member_removed',
      targetType: 'workspace_member',
      targetId: new mongoose.Types.ObjectId(targetUserId),
      changeMetadata: { removedRole: member.role },
    });

    res.json({ message: 'Member removed', workspace });
  } catch (error) {
    console.error('Remove member error:', error);
    res.status(500).json({ error: 'Failed to remove member' });
  }
});

// Get workspace members with display names
router.get('/:workspaceId/members', requireAuth, requireWorkspaceRole('viewer'), async (req: WorkspaceRequest, res: Response): Promise<void> => {
  try {
    const workspace = await Workspace.findById(req.workspaceId);
    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found' });
      return;
    }

    const activeMembers = workspace.members.filter((m) => m.status === 'active');
    const userIds = activeMembers.map((m) => m.userId);

    const users = await User.find({ _id: { $in: userIds } }).select('_id email displayName');
    const userMap = new Map(users.map((u) => [u._id.toString(), u]));

    const members = activeMembers.map((m) => {
      const user = userMap.get(m.userId.toString());
      return {
        userId: m.userId,
        role: m.role,
        status: m.status,
        joinedAt: m.joinedAt,
        email: user?.email ?? null,
        displayName: user?.displayName ?? null,
      };
    });

    res.json({ members });
  } catch (error) {
    console.error('Get members error:', error);
    res.status(500).json({ error: 'Failed to fetch members' });
  }
});

export default router;
