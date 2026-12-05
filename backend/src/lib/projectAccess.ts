/**
 * Shared helper: resolve a project and verify the requesting user's workspace role.
 *
 * Returns `{ project, role }` on success, or `{ project: null, role: null }` on
 * any failure (not found, deleted, no membership, insufficient role).
 *
 * Keeping this in one place eliminates the identical duplication that existed in
 * projects.ts and phase3.ts and ensures access-control logic stays consistent.
 */
import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { Workspace } from '../models/Workspace.js';

export type WorkspaceRole = 'owner' | 'editor' | 'viewer';

const ROLE_HIERARCHY: Record<WorkspaceRole, number> = { owner: 3, editor: 2, viewer: 1 };

export async function getProjectWithAccess(
  projectId: string | string[],
  userId: string,
  requiredRole: WorkspaceRole = 'viewer'
): Promise<{ project: InstanceType<typeof Project> | null; role: WorkspaceRole | null }> {
  const id = Array.isArray(projectId) ? projectId[0] : projectId;

  if (!mongoose.Types.ObjectId.isValid(id)) return { project: null, role: null };

  const project = await Project.findOne({ _id: id, deletedAt: { $exists: false } });
  if (!project) return { project: null, role: null };

  const workspace = await Workspace.findById(project.workspaceId);
  if (!workspace) return { project: null, role: null };

  const member = workspace.members.find(
    (m) => m.userId.toString() === userId && m.status === 'active'
  );
  if (!member) return { project: null, role: null };

  const memberLevel = ROLE_HIERARCHY[member.role as WorkspaceRole] ?? 0;
  const requiredLevel = ROLE_HIERARCHY[requiredRole];

  if (memberLevel < requiredLevel) return { project: null, role: member.role as WorkspaceRole };

  return { project, role: member.role as WorkspaceRole };
}
