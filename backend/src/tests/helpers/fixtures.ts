/**
 * Test fixture factory.
 *
 * Creates real Mongoose documents in the test database and returns them along
 * with signed JWT tokens that can be used as Bearer headers in supertest calls.
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { signToken } from '../../lib/jwt.js';
import { User } from '../../models/User.js';
import { Workspace } from '../../models/Workspace.js';
import { Project } from '../../models/Project.js';
import { EvidenceRecord } from '../../models/EvidenceRecord.js';
import { Requirement } from '../../models/Requirement.js';
import { ConflictGroup } from '../../models/ConflictGroup.js';
import { AnalysisVersion } from '../../models/AnalysisVersion.js';
import { RequirementProposal } from '../../models/RequirementProposal.js';

// ─── Users ───────────────────────────────────────────────────────────────────

export async function createUser(email: string, displayName = 'Test User') {
  const passwordHash = await bcrypt.hash('password123', 1); // low rounds for speed
  const user = await User.create({ email, displayName, passwordHash });
  const token = signToken({ userId: user._id.toString(), email: user.email });
  return { user, token, authHeader: `Bearer ${token}` };
}

// ─── Workspace ───────────────────────────────────────────────────────────────

export async function createWorkspace(
  ownerId: mongoose.Types.ObjectId,
  name = 'Test Workspace',
  aiEnabled = true
) {
  return Workspace.create({
    name,
    type: 'personal',
    ownerUserId: ownerId,
    members: [{ userId: ownerId, role: 'owner', status: 'active', joinedAt: new Date() }],
    aiProcessingConsent: { enabled: aiEnabled, consentVersion: 'v1.0',
      acceptedByUserId: ownerId, acceptedAt: new Date() },
  });
}

export async function addMemberToWorkspace(
  workspace: InstanceType<typeof Workspace>,
  userId: mongoose.Types.ObjectId,
  role: 'editor' | 'viewer'
) {
  workspace.members.push({ userId, role, status: 'active', joinedAt: new Date() });
  await workspace.save();
  return workspace;
}

// ─── Project ─────────────────────────────────────────────────────────────────

export async function createProject(
  workspaceId: mongoose.Types.ObjectId,
  createdBy: mongoose.Types.ObjectId,
  title = 'Test Project'
) {
  const project = await Project.create({
    workspaceId,
    title,
    createdBy,
    categoryStatus: 'pending',
  });

  const evidence = await EvidenceRecord.create({
    projectId: project._id,
    sourceType: 'original_request',
    text: 'We need an e-commerce site with Stripe payment processing and product management.',
    fidelity: 'verbatim',
    recordedByUserId: createdBy,
  });

  return { project, evidence };
}

// ─── Analysis Version + Requirements ─────────────────────────────────────────

export async function createAnalysisWithRequirements(
  projectId: mongoose.Types.ObjectId,
  evidenceId: mongoose.Types.ObjectId,
  createdBy: mongoose.Types.ObjectId,
  sourceText: string
) {
  const analysisVersion = await AnalysisVersion.create({
    projectId,
    versionNumber: 1,
    evidenceRecordIds: [evidenceId],
    categoryUsed: 'E-commerce',
    requirementIds: [],
    conflictGroupIds: [],
    clarificationQuestionIds: [],
    providerId: 'groq',
    modelId: 'test-model',
    schemaVersion: 'v1.0',
    validationStatus: 'valid',
    createdBy,
  });

  // "unclear" requirement (candidate for proposal)
  const unclearReq = await Requirement.create({
    projectId,
    analysisVersionId: analysisVersion._id,
    logicalRequirementId: new mongoose.Types.ObjectId().toString(),
    versionNumber: 1,
    text: 'Stripe payment processing',
    requirementType: 'functional',
    status: 'unclear',
    evidenceTraces: [{
      sourceRecordId: evidenceId,
      evidenceQuote: 'Stripe payment processing',
      startOffset: sourceText.indexOf('Stripe payment processing'),
      endOffset: sourceText.indexOf('Stripe payment processing') + 'Stripe payment processing'.length,
    }],
    classificationReason: 'Payment provider mentioned but integration scope unclear',
    lifecycleState: 'active',
    createdFrom: 'request',
  });

  // "conflict" requirement pair for conflict-resolution tests
  const conflictReq1 = await Requirement.create({
    projectId,
    analysisVersionId: analysisVersion._id,
    logicalRequirementId: new mongoose.Types.ObjectId().toString(),
    versionNumber: 1,
    text: 'The site should use Stripe for payments',
    requirementType: 'functional',
    status: 'conflict',
    evidenceTraces: [{
      sourceRecordId: evidenceId,
      evidenceQuote: 'Stripe payment processing',
      startOffset: sourceText.indexOf('Stripe payment processing'),
      endOffset: sourceText.indexOf('Stripe payment processing') + 'Stripe payment processing'.length,
    }],
    classificationReason: 'Conflicts with PayPal mention',
    lifecycleState: 'active',
    createdFrom: 'request',
  });

  const conflictReq2 = await Requirement.create({
    projectId,
    analysisVersionId: analysisVersion._id,
    logicalRequirementId: new mongoose.Types.ObjectId().toString(),
    versionNumber: 1,
    text: 'The site should use PayPal for payments',
    requirementType: 'functional',
    status: 'conflict',
    evidenceTraces: [{
      sourceRecordId: evidenceId,
      evidenceQuote: 'Stripe payment processing',
      startOffset: sourceText.indexOf('Stripe payment processing'),
      endOffset: sourceText.indexOf('Stripe payment processing') + 'Stripe payment processing'.length,
    }],
    classificationReason: 'Conflicts with Stripe mention',
    lifecycleState: 'active',
    createdFrom: 'request',
  });

  const conflictGroup = await ConflictGroup.create({
    projectId,
    analysisVersionId: analysisVersion._id,
    memberRequirementIds: [conflictReq1._id, conflictReq2._id],
    explanation: 'Two conflicting payment providers mentioned',
    clarificationQuestionIds: [],
    resolutionStatus: 'unresolved',
  });

  // Update project
  await Project.findByIdAndUpdate(projectId, {
    currentAnalysisVersionId: analysisVersion._id,
    analysisStale: false,
    confirmedCategory: 'E-commerce',
    categoryStatus: 'confirmed',
  });

  await AnalysisVersion.findByIdAndUpdate(analysisVersion._id, {
    requirementIds: [unclearReq._id, conflictReq1._id, conflictReq2._id],
    conflictGroupIds: [conflictGroup._id],
  });

  return { analysisVersion, unclearReq, conflictReq1, conflictReq2, conflictGroup };
}

// ─── Proposal ────────────────────────────────────────────────────────────────

export async function createProposal(
  requirementId: mongoose.Types.ObjectId,
  projectId: mongoose.Types.ObjectId,
  createdBy: mongoose.Types.ObjectId,
  proposedValue = 'Stripe with 3D Secure and webhook support'
) {
  return RequirementProposal.create({
    baseRequirementId: requirementId,
    projectId,
    proposedValue,
    reason: 'Client confirmed in email',
    createdBy,
    supportingEvidenceRecordIds: [],
    status: 'pending',
  });
}
