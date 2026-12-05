import { Router, Response } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Project } from '../models/Project.js';
import { EvidenceRecord } from '../models/EvidenceRecord.js';
import { Requirement } from '../models/Requirement.js';
import { ConflictGroup } from '../models/ConflictGroup.js';
import { ClarificationQuestion } from '../models/ClarificationQuestion.js';
import { ClarificationResponse } from '../models/ClarificationResponse.js';
import { RequirementProposal } from '../models/RequirementProposal.js';
import { AnalysisVersion } from '../models/AnalysisVersion.js';
import { BriefDraft } from '../models/BriefDraft.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { Stakeholder } from '../models/Stakeholder.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { GroqProvider } from '../services/ai/groqProvider.js';
import {
  categorySchema,
  analysisSchema,
  AnalysisResult,
} from '../services/ai/types.js';
import {
  validateRequirement,
  repairRequirementEvidence,
  EvidenceValidationError,
} from '../services/ai/evidenceValidator.js';
import { getChecklistForCategory } from '../services/ai/domainChecklists.js';
import { getProjectWithAccess } from '../lib/projectAccess.js';
import { Workspace } from '../models/Workspace.js';

const router = Router();

// ─── Project CRUD ───────────────────────────────────────────────────────────

const createProjectSchema = z.object({
  workspaceId: z.string(),
  title: z.string().min(1).max(200),
  originalRequest: z.string().min(1).max(50000),
});

// Create project with initial evidence record
router.post('/', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { workspaceId, title, originalRequest } = createProjectSchema.parse(req.body);

    // Verify workspace access
    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const member = workspace.members.find(
      (m) => m.userId.toString() === req.userId && m.status === 'active'
    );
    if (!member || member.role === 'viewer') {
      res.status(403).json({ error: 'Requires editor role or higher' });
      return;
    }

    // Create project
    const project = await Project.create({
      workspaceId,
      title,
      createdBy: req.userId,
    });

    // ADR-0001: Store original request as immutable evidence record
    const evidenceRecord = await EvidenceRecord.create({
      projectId: project._id,
      sourceType: 'original_request',
      text: originalRequest,
      fidelity: 'verbatim',
      recordedByUserId: req.userId,
    });

    await AuditEvent.create({
      workspaceId,
      projectId: project._id,
      actorUserId: req.userId,
      eventType: 'project.created',
      targetType: 'project',
      targetId: project._id,
    });

    res.status(201).json({
      project,
      evidenceRecord,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    console.error('Create project error:', error);
    res.status(500).json({ error: 'Failed to create project' });
  }
});

// Get a project
router.get('/:projectId', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);

    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    res.json({ project, role });
  } catch (error) {
    console.error('Get project error:', error);
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});

// Get projects for a workspace
router.get('/workspace/:workspaceId', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const workspace = await Workspace.findById(req.params.workspaceId);
    if (!workspace) {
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

    const projects = await Project.find({
      workspaceId: req.params.workspaceId,
      deletedAt: { $exists: false },
    }).sort({ createdAt: -1 });

    res.json({ projects });
  } catch (error) {
    console.error('Get projects error:', error);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
});

// ─── Evidence ───────────────────────────────────────────────────────────────

router.get('/:projectId/evidence', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const evidenceRecords = await EvidenceRecord.find({ projectId: project._id }).sort({ createdAt: 1 });
    res.json({ evidenceRecords });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch evidence' });
  }
});

const addEvidenceSchema = z.object({
  sourceType: z.enum(['original_request', 'client_message', 'meeting', 'call', 'other']),
  text: z.string().min(1).max(50000),
  fidelity: z.enum(['verbatim', 'paraphrased']),
  stakeholderId: z.string().optional(),
  capturedAt: z.string().optional(),
});

router.post('/:projectId/evidence', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'editor');
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found or insufficient access' });
      return;
    }

    const data = addEvidenceSchema.parse(req.body);

    const evidenceRecord = await EvidenceRecord.create({
      projectId: project._id,
      ...data,
      capturedAt: data.capturedAt ? new Date(data.capturedAt) : undefined,
      recordedByUserId: req.userId,
    });

    // Mark current analysis as stale so the UI can prompt for reanalysis (ADR-0005)
    if (project.currentAnalysisVersionId) {
      await Project.findByIdAndUpdate(project._id, { analysisStale: true });
    }

    await AuditEvent.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      actorUserId: req.userId,
      eventType: 'evidence.added',
      targetType: 'evidence_record',
      targetId: evidenceRecord._id,
    });

    res.status(201).json({ evidenceRecord });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    res.status(500).json({ error: 'Failed to add evidence' });
  }
});

// ─── Category Suggestion ────────────────────────────────────────────────────

router.post('/:projectId/category-suggestion', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'editor');
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found or insufficient access' });
      return;
    }

    // Check AI consent
    const workspace = await Workspace.findById(project.workspaceId);
    if (!workspace?.aiProcessingConsent?.enabled) {
      res.status(422).json({ error: 'AI processing is not enabled for this workspace. The workspace owner must enable it in settings.' });
      return;
    }

    // Get original request
    const originalEvidence = await EvidenceRecord.findOne({
      projectId: project._id,
      sourceType: 'original_request',
    });

    if (!originalEvidence) {
      res.status(422).json({ error: 'No original request evidence found' });
      return;
    }

    const provider = new GroqProvider();
    const rawResult = await provider.suggestCategory({ requestText: originalEvidence.text });
    const parsed = categorySchema.safeParse(rawResult);

    if (!parsed.success) {
      res.status(502).json({ error: 'Invalid response from AI provider', details: parsed.error.errors });
      return;
    }

    // Update project with suggestion
    await Project.findByIdAndUpdate(project._id, {
      categorySuggestion: parsed.data.suggestedCategory,
      categoryConfidence: parsed.data.confidence,
      categoryRationale: parsed.data.rationale,
      categoryStatus: 'pending',
    });

    res.json({
      suggestedCategory: parsed.data.suggestedCategory,
      confidence: parsed.data.confidence,
      rationale: parsed.data.rationale,
    });
  } catch (error) {
    console.error('Category suggestion error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    res.status(503).json({ error: `AI provider error: ${message}` });
  }
});

// Confirm category
router.patch('/:projectId/category-confirmation', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'editor');
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found or insufficient access' });
      return;
    }

    const schema = z.object({
      confirmedCategory: z.string().min(1),
      status: z.enum(['confirmed', 'needs_clarification']),
    });

    const { confirmedCategory, status } = schema.parse(req.body);

    await Project.findByIdAndUpdate(project._id, {
      confirmedCategory,
      categoryStatus: status,
    });

    res.json({ confirmedCategory, categoryStatus: status });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    res.status(500).json({ error: 'Failed to confirm category' });
  }
});

// ─── Analysis ───────────────────────────────────────────────────────────────

router.post('/:projectId/analyse', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'editor');
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found or insufficient access' });
      return;
    }

    // Check AI consent (ADR-0004)
    const workspace = await Workspace.findById(project.workspaceId);
    if (!workspace?.aiProcessingConsent?.enabled) {
      res.status(422).json({ error: 'AI processing is not enabled. The workspace owner must enable it in settings.' });
      return;
    }

    // Get all evidence records for this project
    const evidenceRecords = await EvidenceRecord.find({ projectId: project._id }).sort({ createdAt: 1 });

    if (!evidenceRecords.length) {
      res.status(422).json({ error: 'No evidence records found. Add an original request first.' });
      return;
    }

    // Use the original request as primary evidence
    const originalEvidence = evidenceRecords.find((e) => e.sourceType === 'original_request');
    if (!originalEvidence) {
      res.status(422).json({ error: 'Original request evidence record not found' });
      return;
    }

    const category = project.confirmedCategory || project.categorySuggestion || 'Unknown';
    const checklistItems = project.categoryStatus === 'confirmed' ? getChecklistForCategory(category) : [];

    let analysisResult: AnalysisResult;
    let providerId: string;
    let modelId: string;

    try {
      const provider = new GroqProvider();
      providerId = provider.id;
      modelId = provider.modelId;

      const rawResult = await provider.analyzeRequest({
        originalRequest: originalEvidence.text,
        evidenceRecordId: originalEvidence._id.toString(),
        category,
        categoryChecklist: checklistItems.map((item) => `${item.area}: ${item.question}`),
      });

      const parsed = analysisSchema.safeParse(rawResult);
      if (!parsed.success) {
        console.error('Schema validation failed:', JSON.stringify(parsed.error.errors, null, 2));
        console.error('Raw AI result:', JSON.stringify(rawResult, null, 2));
        res.status(502).json({
          error: 'AI response did not match expected schema',
          details: parsed.error.errors,
          rawResult,
        });
        return;
      }

      analysisResult = {
        ...parsed.data,
        requirements: parsed.data.requirements.map((item) =>
          repairRequirementEvidence(originalEvidence.text, item)
        ),
      };
    } catch (aiError) {
      console.error('AI provider error:', aiError);
      const message = aiError instanceof Error ? aiError.message : 'Unknown error';
      res.status(503).json({
        error: `AI provider error: ${message}. The original request has been preserved.`,
      });
      return;
    }

    // Validate evidence traces (ADR-0001, ADR-0002)
    const validationErrors: string[] = [];
    for (const req_item of analysisResult.requirements) {
      try {
        validateRequirement(originalEvidence.text, req_item);
      } catch (err) {
        if (err instanceof EvidenceValidationError) {
          validationErrors.push(`"${req_item.text}": ${err.message}`);
        }
      }
    }

    if (validationErrors.length > 0) {
      res.status(422).json({
        error: 'Evidence validation failed. Some requirements have invalid quotes or offsets.',
        validationErrors,
      });
      return;
    }

    // Get next version number
    const lastVersion = await AnalysisVersion.findOne({ projectId: project._id }).sort({ versionNumber: -1 });
    const nextVersionNumber = (lastVersion?.versionNumber ?? 0) + 1;

    // Save analysis version
    const analysisVersion = await AnalysisVersion.create({
      projectId: project._id,
      versionNumber: nextVersionNumber,
      evidenceRecordIds: evidenceRecords.map((e) => e._id),
      categoryUsed: category,
      categoryConfirmedBy: project.categoryStatus === 'confirmed' ? req.userId : undefined,
      requirementIds: [],
      conflictGroupIds: [],
      clarificationQuestionIds: [],
      providerId,
      modelId,
      schemaVersion: 'v1.0',
      validationStatus: 'valid',
      createdBy: req.userId,
    });

    // Save requirements
    const savedRequirements = await Promise.all(
      analysisResult.requirements.map(async (reqData, _idx) => {
        const requirement = await Requirement.create({
          projectId: project._id,
          analysisVersionId: analysisVersion._id,
          logicalRequirementId: new mongoose.Types.ObjectId().toString(),
          versionNumber: 1,
          text: reqData.text,
          requirementType: reqData.requirementType,
          status: reqData.status,
          evidenceTraces: reqData.evidenceTraces.map((trace) => ({
            sourceRecordId: originalEvidence._id,
            evidenceQuote: trace.evidenceQuote,
            startOffset: trace.startOffset,
            endOffset: trace.endOffset,
          })),
          classificationReason: reqData.classificationReason,
          aiConfidenceEstimate: reqData.aiConfidenceEstimate,
          needsReview: reqData.needsReview ?? false,
          lifecycleState: 'active',
          createdFrom: 'request',
        });
        return requirement;
      })
    );

    // Save conflict groups
    const savedConflicts: Array<InstanceType<typeof ConflictGroup>> = [];
    if (analysisResult.conflictGroups) {
      for (const cg of analysisResult.conflictGroups) {
        const memberIds = cg.memberRequirementIndices
          .filter((idx) => idx < savedRequirements.length)
          .map((idx) => savedRequirements[idx]._id);

        const conflictGroup = await ConflictGroup.create({
          projectId: project._id,
          analysisVersionId: analysisVersion._id,
          memberRequirementIds: memberIds,
          explanation: cg.explanation,
          clarificationQuestionIds: [],
          resolutionStatus: 'unresolved',
        });
        savedConflicts.push(conflictGroup);
      }
    }

    // Save clarification questions
    const savedQuestions: Array<InstanceType<typeof ClarificationQuestion>> = [];
    if (analysisResult.clarificationQuestions) {
      for (const q of analysisResult.clarificationQuestions) {
        const linkedIds = q.linkedRequirementIndices
          .filter((idx) => idx < savedRequirements.length)
          .map((idx) => savedRequirements[idx]._id);

        const question = await ClarificationQuestion.create({
          projectId: project._id,
          questionText: q.questionText,
          linkedRequirementIds: linkedIds,
          priority: q.priority,
          priorityReason: q.priorityReason || 'AI-generated clarification question.',
          status: 'open',
        });
        savedQuestions.push(question);
      }
    }

    // Update analysis version with actual IDs
    await AnalysisVersion.findByIdAndUpdate(analysisVersion._id, {
      requirementIds: savedRequirements.map((r) => r._id),
      conflictGroupIds: savedConflicts.map((c) => c._id),
      clarificationQuestionIds: savedQuestions.map((q) => q._id),
    });

    // Update project with current analysis version and clear staleness flag
    await Project.findByIdAndUpdate(project._id, {
      currentAnalysisVersionId: analysisVersion._id,
      analysisStale: false,
      $inc: { revision: 1 },
    });

    await AuditEvent.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      actorUserId: req.userId,
      eventType: 'analysis.completed',
      targetType: 'analysis_version',
      targetId: analysisVersion._id,
      changeMetadata: {
        versionNumber: nextVersionNumber,
        requirementCount: savedRequirements.length,
        conflictCount: savedConflicts.length,
        questionCount: savedQuestions.length,
        providerId,
        modelId,
      },
    });

    res.status(201).json({
      analysisVersion,
      requirements: savedRequirements,
      conflictGroups: savedConflicts,
      clarificationQuestions: savedQuestions,
    });
  } catch (error) {
    console.error('Analysis error:', error);
    res.status(500).json({ error: 'Analysis failed. The original request has been preserved.' });
  }
});

// Get requirements for a project — supports ?status=confirmed|unclear|conflict|missing&lifecycle=active
router.get('/:projectId/requirements', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const analysisVersionId = project.currentAnalysisVersionId;
    if (!analysisVersionId) {
      res.json({ requirements: [], message: 'No analysis has been run yet' });
      return;
    }

    const filter: Record<string, unknown> = {
      projectId: project._id,
      analysisVersionId,
    };

    // Optional status filter
    const statusFilter = req.query.status as string | undefined;
    const validStatuses = ['confirmed', 'unclear', 'conflict', 'missing'];
    if (statusFilter && validStatuses.includes(statusFilter)) {
      filter.status = statusFilter;
    }

    // Optional lifecycle filter — default active only
    const lifecycleFilter = req.query.lifecycle as string | undefined;
    if (lifecycleFilter) {
      filter.lifecycleState = lifecycleFilter;
    }

    const requirements = await Requirement.find(filter).sort({ status: 1, createdAt: 1 });

    res.json({ requirements });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch requirements' });
  }
});

// Get analysis versions
router.get('/:projectId/analysis-versions', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const versions = await AnalysisVersion.find({ projectId: project._id }).sort({ versionNumber: -1 });
    res.json({ versions });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch analysis versions' });
  }
});

// Get clarification questions
router.get('/:projectId/clarification-questions', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const questions = await ClarificationQuestion.find({ projectId: project._id })
      .sort({ priority: 1, createdAt: 1 });

    res.json({ questions });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch clarification questions' });
  }
});

// Record clarification response
const clarificationResponseSchema = z.object({
  responseText: z.string().min(1),
  responseFidelity: z.enum(['verbatim', 'paraphrased']),
  sourceType: z.enum(['client_message', 'meeting', 'call', 'other']),
  stakeholderId: z.string().optional(),
  receivedAt: z.string().optional(),
});

router.post('/:projectId/clarification-questions/:questionId/responses', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'editor');
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found or insufficient access' });
      return;
    }

    const question = await ClarificationQuestion.findOne({
      _id: req.params.questionId,
      projectId: project._id,
    });

    if (!question) {
      res.status(404).json({ error: 'Clarification question not found' });
      return;
    }

    const data = clarificationResponseSchema.parse(req.body);

    // Create evidence record for the response
    const evidenceRecord = await EvidenceRecord.create({
      projectId: project._id,
      sourceType: data.sourceType,
      text: data.responseText,
      fidelity: data.responseFidelity,
      stakeholderId: data.stakeholderId,
      capturedAt: data.receivedAt ? new Date(data.receivedAt) : new Date(),
      recordedByUserId: req.userId,
    });

    // Create clarification response record
    const response = await ClarificationResponse.create({
      questionId: question._id,
      evidenceRecordId: evidenceRecord._id,
      responseFidelity: data.responseFidelity,
      sourceType: data.sourceType,
      stakeholderId: data.stakeholderId,
      recordedByUserId: req.userId,
      receivedAt: data.receivedAt ? new Date(data.receivedAt) : new Date(),
      approvalStatus: 'pending',
    });

    // Update question status
    await ClarificationQuestion.findByIdAndUpdate(question._id, { status: 'answered' });

    await AuditEvent.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      actorUserId: req.userId,
      eventType: 'clarification.response_recorded',
      targetType: 'clarification_response',
      targetId: response._id,
    });

    res.status(201).json({ response, evidenceRecord });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    res.status(500).json({ error: 'Failed to record response' });
  }
});

// Get conflicts — populate member requirements so the UI can show quotations
router.get('/:projectId/conflicts', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const conflicts = await ConflictGroup.find({ projectId: project._id });

    // Populate member requirements so the workspace can display both sides
    const populated = await Promise.all(
      conflicts.map(async (cg) => {
        const memberRequirements = await Requirement.find({
          _id: { $in: cg.memberRequirementIds },
        }).select('text status evidenceTraces classificationReason');
        return { ...cg.toObject(), memberRequirements };
      })
    );

    res.json({ conflicts: populated });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch conflicts' });
  }
});

// GET /api/projects/:projectId/analysis  — returns current analysis version + summary
router.get('/:projectId/analysis', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (!project.currentAnalysisVersionId) {
      res.json({ analysis: null, message: 'No analysis has been run yet' });
      return;
    }

    const analysisVersion = await AnalysisVersion.findById(project.currentAnalysisVersionId);
    if (!analysisVersion) {
      res.json({ analysis: null, message: 'Analysis version not found' });
      return;
    }

    const requirements = await Requirement.find({
      projectId: project._id,
      analysisVersionId: project.currentAnalysisVersionId,
      lifecycleState: 'active',
    });

    const counts = {
      confirmed: requirements.filter((r) => r.status === 'confirmed').length,
      unclear: requirements.filter((r) => r.status === 'unclear').length,
      conflict: requirements.filter((r) => r.status === 'conflict').length,
      missing: requirements.filter((r) => r.status === 'missing').length,
      total: requirements.length,
    };

    res.json({ analysis: analysisVersion, counts });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch analysis' });
  }
});

// GET /api/projects/:projectId/analysis/:analysisId — specific version
router.get('/:projectId/analysis/:analysisId', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.analysisId as string)) {
      res.status(400).json({ error: 'Invalid analysis ID' });
      return;
    }

    const analysisVersion = await AnalysisVersion.findOne({
      _id: req.params.analysisId,
      projectId: project._id,
    });

    if (!analysisVersion) {
      res.status(404).json({ error: 'Analysis version not found' });
      return;
    }

    const requirements = await Requirement.find({
      projectId: project._id,
      analysisVersionId: analysisVersion._id,
    });

    const conflictGroups = await ConflictGroup.find({
      projectId: project._id,
      analysisVersionId: analysisVersion._id,
    });

    const questions = await ClarificationQuestion.find({
      projectId: project._id,
    }).sort({ priority: 1 });

    res.json({ analysisVersion, requirements, conflictGroups, questions });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch analysis version' });
  }
});

// GET /api/projects/:projectId/requirements/:requirementId — single requirement with evidence
router.get('/:projectId/requirements/:requirementId', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.requirementId as string)) {
      res.status(400).json({ error: 'Invalid requirement ID' });
      return;
    }

    const requirement = await Requirement.findOne({
      _id: req.params.requirementId,
      projectId: project._id,
    });

    if (!requirement) {
      res.status(404).json({ error: 'Requirement not found' });
      return;
    }

    // Fetch associated evidence records
    const evidenceIds = requirement.evidenceTraces.map((t) => t.sourceRecordId);
    const evidenceRecords = await EvidenceRecord.find({ _id: { $in: evidenceIds } });

    res.json({ requirement, evidenceRecords });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch requirement' });
  }
});

// PATCH /api/projects/:projectId/category — confirm or modify category
router.patch('/:projectId/category', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'editor');
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found or insufficient access' });
      return;
    }

    const schema = z.object({
      confirmedCategory: z.string().min(1),
      status: z.enum(['confirmed', 'needs_clarification']),
    });

    const { confirmedCategory, status } = schema.parse(req.body);

    const updated = await Project.findByIdAndUpdate(
      project._id,
      { confirmedCategory, categoryStatus: status },
      { new: true }
    );

    await AuditEvent.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      actorUserId: req.userId,
      eventType: 'category.confirmed',
      targetType: 'project',
      targetId: project._id,
      changeMetadata: { confirmedCategory, status },
    });

    res.json({ confirmedCategory, categoryStatus: status, project: updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    res.status(500).json({ error: 'Failed to update category' });
  }
});

// Submit requirement proposal
const proposalSchema = z.object({
  proposedValue: z.string().min(1),
  reason: z.string().min(1),
  supportingEvidenceRecordIds: z.array(z.string()).optional(),
});

router.post('/:projectId/requirements/:requirementId/proposals', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'editor');
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found or insufficient access' });
      return;
    }

    const requirement = await Requirement.findOne({
      _id: req.params.requirementId,
      projectId: project._id,
    });

    if (!requirement) {
      res.status(404).json({ error: 'Requirement not found' });
      return;
    }

    const { proposedValue, reason, supportingEvidenceRecordIds } = proposalSchema.parse(req.body);

    const proposal = await RequirementProposal.create({
      baseRequirementId: requirement._id,
      projectId: project._id,
      proposedValue,
      reason,
      createdBy: req.userId,
      supportingEvidenceRecordIds: supportingEvidenceRecordIds ?? [],
      status: 'pending',
    });

    res.status(201).json({ proposal });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    res.status(500).json({ error: 'Failed to create proposal' });
  }
});

// Approve proposal (owner only) — ADR-0005: creates new Requirement version
router.post('/:projectId/proposals/:proposalId/approve', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'owner');
    if (!project || !role) {
      res.status(403).json({ error: 'Only workspace owners can approve proposals' });
      return;
    }

    const proposal = await RequirementProposal.findOne({
      _id: req.params.proposalId,
      projectId: project._id,
      status: 'pending',
    });

    if (!proposal) {
      res.status(404).json({ error: 'Pending proposal not found' });
      return;
    }

    const baseRequirement = await Requirement.findById(proposal.baseRequirementId);
    if (!baseRequirement) {
      res.status(404).json({ error: 'Base requirement not found' });
      return;
    }

    // ADR-0005: Create new version, preserve original, mark old superseded
    const newRequirement = await Requirement.create({
      projectId: project._id,
      analysisVersionId: baseRequirement.analysisVersionId,
      logicalRequirementId: baseRequirement.logicalRequirementId,
      versionNumber: baseRequirement.versionNumber + 1,
      text: proposal.proposedValue,
      requirementType: baseRequirement.requirementType,
      status: 'confirmed',
      evidenceTraces: baseRequirement.evidenceTraces,
      classificationReason: `Approved from proposal: ${proposal.reason}`,
      lifecycleState: 'active',
      createdFrom: 'proposal',
      createdBy: req.userId,
      supersedesRequirementId: baseRequirement._id,
    });

    // Mark old requirement superseded — never delete, never overwrite
    await Requirement.findByIdAndUpdate(baseRequirement._id, {
      lifecycleState: 'superseded',
      supersededById: newRequirement._id,
    });

    // Record approval on the proposal
    const updatedProposal = await RequirementProposal.findByIdAndUpdate(
      proposal._id,
      {
        status: 'approved',
        approvedByOwnerId: new mongoose.Types.ObjectId(req.userId),
        approvedAt: new Date(),
        resultingRequirementId: newRequirement._id,
      },
      { new: true }
    );

    await AuditEvent.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      actorUserId: req.userId,
      eventType: 'proposal.approved',
      targetType: 'requirement_proposal',
      targetId: proposal._id,
      changeMetadata: {
        newRequirementId: newRequirement._id,
        supersededId: baseRequirement._id,
        logicalRequirementId: baseRequirement.logicalRequirementId,
        newVersionNumber: newRequirement.versionNumber,
      },
    });

    res.json({ proposal: updatedProposal, newRequirement });
  } catch (error) {
    console.error('Approve proposal error:', error);
    res.status(500).json({ error: 'Failed to approve proposal' });
  }
});

// Reject proposal (owner only)
router.post('/:projectId/proposals/:proposalId/reject', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'owner');
    if (!project || !role) {
      res.status(403).json({ error: 'Only workspace owners can reject proposals' });
      return;
    }

    const schema = z.object({ reason: z.string().max(1000).optional() });
    const { reason } = schema.parse(req.body);

    const proposal = await RequirementProposal.findOneAndUpdate(
      { _id: req.params.proposalId, projectId: project._id, status: 'pending' },
      { status: 'rejected' },
      { new: true }
    );

    if (!proposal) {
      res.status(404).json({ error: 'Pending proposal not found' });
      return;
    }

    await AuditEvent.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      actorUserId: req.userId,
      eventType: 'proposal.rejected',
      targetType: 'requirement_proposal',
      targetId: proposal._id,
      changeMetadata: { reason },
    });

    res.json({ proposal, message: 'Proposal rejected' });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    console.error('Reject proposal error:', error);
    res.status(500).json({ error: 'Failed to reject proposal' });
  }
});

// ─── Brief Draft ─────────────────────────────────────────────────────────────

router.get('/:projectId/brief', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const viewType = (req.query.view as string) === 'client' ? 'client' : 'internal';
    const brief = await BriefDraft.findOne({ projectId: project._id, viewType });

    res.json({ brief });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch brief' });
  }
});
const updateBriefSchema = z.object({
  sections: z.array(z.object({
    key: z.string(),
    title: z.string(),
    content: z.string(),
    order: z.number(),
  })),
  viewType: z.enum(['internal', 'client']),
  revision: z.number(),
});

router.patch('/:projectId/brief', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'editor');
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found or insufficient access' });
      return;
    }

    const { sections, viewType, revision } = updateBriefSchema.parse(req.body);

    const existingBrief = await BriefDraft.findOne({ projectId: project._id, viewType });

    if (existingBrief) {
      // ADR-0005: Optimistic concurrency check
      if (existingBrief.revision !== revision) {
        res.status(409).json({
          error: 'Concurrency conflict: brief was modified by another editor',
          currentRevision: existingBrief.revision,
          yourRevision: revision,
        });
        return;
      }

      existingBrief.sections = sections;
      existingBrief.revision += 1;
      existingBrief.updatedBy = new mongoose.Types.ObjectId(req.userId);
      await existingBrief.save();

      res.json({ brief: existingBrief });
    } else {
      const brief = await BriefDraft.create({
        projectId: project._id,
        viewType,
        sections,
        revision: 1,
        createdBy: req.userId,
        updatedBy: req.userId,
      });
      res.status(201).json({ brief });
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    res.status(500).json({ error: 'Failed to save brief' });
  }
});

// Generate brief from analysis
router.post('/:projectId/brief/generate', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'editor');
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found or insufficient access' });
      return;
    }

    if (!project.currentAnalysisVersionId) {
      res.status(422).json({ error: 'Run analysis first before generating a brief' });
      return;
    }

    const requirements = await Requirement.find({
      projectId: project._id,
      analysisVersionId: project.currentAnalysisVersionId,
      lifecycleState: 'active',
    });

    const confirmed = requirements.filter((r) => r.status === 'confirmed');
    const unclear = requirements.filter((r) => r.status === 'unclear');
    const conflicts = requirements.filter((r) => r.status === 'conflict');
    const missing = requirements.filter((r) => r.status === 'missing');

    const viewType = (req.query.view as string) === 'client' ? 'client' : 'internal';

    const confirmedList = confirmed.map((r) => `- ${r.text}`).join('\n') || 'To be confirmed';
    const unclearList = unclear.map((r) => `- ${r.text} _(requires clarification)_`).join('\n');
    const conflictList = conflicts.map((r) => `- ${r.text} _(conflicting instructions)_`).join('\n');
    const missingList = missing.map((r) => `- ${r.text}`).join('\n');

    const sections = [
      {
        key: 'overview',
        title: 'Project Overview and Objectives',
        content: `# ${project.title}\n\n**Category:** ${project.confirmedCategory || 'To be confirmed'}\n\n**Overview:** To be confirmed`,
        order: 1,
      },
      {
        key: 'scope',
        title: 'Confirmed Scope and Deliverables',
        content: confirmed.length > 0 ? confirmedList : 'To be confirmed',
        order: 2,
      },
      {
        key: 'functional',
        title: 'Functional Requirements',
        content: confirmed.filter((r) => r.requirementType === 'functional').map((r) => `- ${r.text}`).join('\n') || 'To be confirmed',
        order: 3,
      },
      {
        key: 'non-functional',
        title: 'Non-Functional Requirements',
        content: confirmed.filter((r) => r.requirementType === 'non-functional').map((r) => `- ${r.text}`).join('\n') || 'To be confirmed',
        order: 4,
      },
      {
        key: 'constraints',
        title: 'Constraints and Deadlines',
        content: confirmed.filter((r) => r.requirementType === 'constraint' || r.requirementType === 'deadline').map((r) => `- ${r.text}`).join('\n') || 'To be confirmed',
        order: 5,
      },
      {
        key: 'responsibilities',
        title: 'Stakeholder Responsibilities',
        content: 'To be confirmed',
        order: 6,
      },
      {
        key: 'acceptance',
        title: 'Acceptance Criteria',
        content: 'To be confirmed',
        order: 7,
      },
      {
        key: 'exclusions',
        title: 'Exclusions and Unresolved Decisions',
        content: [
          missingList ? `**Missing decisions:**\n${missingList}` : '',
          unclearList ? `**Requires clarification:**\n${unclearList}` : '',
          conflictList ? `**Conflicting requirements:**\n${conflictList}` : '',
        ].filter(Boolean).join('\n\n') || 'No unresolved decisions at this time',
        order: 8,
      },
    ];

    // For client view: strip internal-only metadata from section content.
    // Internal sections that contain AI confidence, private analysis notes,
    // classification reasons, and unclear/conflict details are removed or
    // replaced with neutral placeholder text.
    const clientSections = viewType === 'client'
      ? sections.map((s) => {
          if (s.key === 'exclusions') {
            // Client view shows only missing decisions, not internal unclear/conflict detail
            return {
              ...s,
              content: missingList
                ? `The following decisions have not yet been confirmed:\n${missingList}`
                : 'No unresolved decisions at this time',
            };
          }
          if (s.key === 'functional' || s.key === 'non-functional') {
            // For client view, only include the confirmed items (already filtered above)
            return s;
          }
          return s;
        })
      : sections;

    const existingBrief = await BriefDraft.findOne({ projectId: project._id, viewType });
    if (existingBrief) {
      existingBrief.sections = clientSections;
      existingBrief.revision += 1;
      existingBrief.analysisVersionId = project.currentAnalysisVersionId;
      existingBrief.updatedBy = new mongoose.Types.ObjectId(req.userId);
      await existingBrief.save();
      res.json({ brief: existingBrief });
    } else {
      const brief = await BriefDraft.create({
        projectId: project._id,
        analysisVersionId: project.currentAnalysisVersionId,
        viewType,
        sections: clientSections,
        revision: 1,
        createdBy: req.userId,
        updatedBy: req.userId,
      });
      res.status(201).json({ brief });
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate brief' });
  }
});

// Stakeholders
router.get('/:projectId/stakeholders', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const stakeholders = await Stakeholder.find({ projectId: project._id });
    res.json({ stakeholders });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch stakeholders' });
  }
});

const stakeholderSchema = z.object({
  nameOrIdentifier: z.string().min(1),
  role: z.string().min(1),
  organisation: z.string().optional(),
  authorityLevel: z.string().optional(),
});

router.post('/:projectId/stakeholders', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!, 'editor');
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found or insufficient access' });
      return;
    }

    const data = stakeholderSchema.parse(req.body);

    const stakeholder = await Stakeholder.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      ...data,
      createdBy: req.userId,
    });

    res.status(201).json({ stakeholder });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: error.errors });
      return;
    }
    res.status(500).json({ error: 'Failed to create stakeholder' });
  }
});

// Audit events
router.get('/:projectId/audit', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess(req.params.projectId, req.userId!);
    if (!project || !role) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }

    const events = await AuditEvent.find({ projectId: project._id }).sort({ createdAt: -1 }).limit(100);

    // Enrich events with actor display names
    const { User } = await import('../models/User.js');
    const actorIds = [...new Set(events.map((e) => e.actorUserId.toString()))];
    const actors = await User.find({ _id: { $in: actorIds } }).select('_id displayName email');
    const actorMap = new Map(actors.map((u) => [u._id.toString(), u]));

    const enriched = events.map((e) => {
      const actor = actorMap.get(e.actorUserId.toString());
      return {
        ...e.toObject(),
        actorDisplayName: actor?.displayName ?? null,
        actorEmail: actor?.email ?? null,
      };
    });

    res.json({ events: enriched });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch audit events' });
  }
});

export default router;
