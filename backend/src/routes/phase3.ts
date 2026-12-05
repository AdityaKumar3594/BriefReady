import { Router, Response } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { requireAuth, AuthRequest } from '../middleware/auth.js';
import { Workspace } from '../models/Workspace.js';
import { Requirement } from '../models/Requirement.js';
import { EvidenceRecord } from '../models/EvidenceRecord.js';
import { AISuggestion } from '../models/AISuggestion.js';
import { CompletenessResult } from '../models/CompletenessResult.js';
import { RequirementProposal } from '../models/RequirementProposal.js';
import { ClarificationQuestion } from '../models/ClarificationQuestion.js';
import { ConflictGroup } from '../models/ConflictGroup.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { GroqProvider } from '../services/ai/groqProvider.js';
import {
  getChecklistForCategory,
  DOMAIN_CHECKLISTS,
  buildPriorityReason,
} from '../services/ai/domainChecklists.js';
import {
  evaluateCompleteness,
  getActionableGaps,
} from '../services/ai/completenessEngine.js';
import { getProjectWithAccess } from '../lib/projectAccess.js';

/**
 * Phase 3 routes — domain completeness, AI suggestions, human review
 *
 * All routes enforce:
 *  - Authentication (requireAuth)
 *  - Workspace-level authorisation via getProjectWithAccess (shared helper)
 *  - Owner/Editor/Viewer permissions
 *  - Zod request validation
 *  - Consistent error responses
 *
 * NOTE: proposal approve/reject routes live exclusively in projects.ts.
 * They are NOT duplicated here (the previous duplicate was broken — it
 * updated proposal status without creating the new Requirement version).
 */

const router = Router();

// ─── POST /api/projects/:projectId/conflicts/:conflictId/resolve ─────────────
// Resolve a conflict group — owner only.
// Records outcome without deleting or overwriting original conflicting evidence.

const resolveConflictSchema = z.object({
  resolution: z.string().min(10, 'Resolution must be at least 10 characters').max(5000),
  selectedRequirementId: z.string().optional(), // the winning requirement ID, if one was chosen
  customText: z.string().min(1).max(5000).optional(), // new custom text if neither side is selected verbatim
});

router.post('/:projectId/conflicts/:conflictId/resolve', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess((req.params.projectId as string), req.userId!, 'owner');
    if (!project || !role) {
      res.status(403).json({ error: 'Only workspace owners can resolve conflicts' });
      return;
    }

    if (!mongoose.Types.ObjectId.isValid((req.params.conflictId as string))) {
      res.status(400).json({ error: 'Invalid conflict ID' });
      return;
    }

    const conflict = await ConflictGroup.findOne({
      _id: (req.params.conflictId as string),
      projectId: project._id,
    });

    if (!conflict) {
      res.status(404).json({ error: 'Conflict group not found' });
      return;
    }

    if (conflict.resolutionStatus === 'resolved') {
      res.status(409).json({ error: 'Conflict has already been resolved' });
      return;
    }

    const { resolution, selectedRequirementId, customText } = resolveConflictSchema.parse(req.body);

    // Validate the selected requirement belongs to this conflict
    if (selectedRequirementId) {
      if (!mongoose.Types.ObjectId.isValid(selectedRequirementId)) {
        res.status(400).json({ error: 'Invalid selectedRequirementId' });
        return;
      }
      const isMember = conflict.memberRequirementIds.some(
        (id) => id.toString() === selectedRequirementId
      );
      if (!isMember) {
        res.status(422).json({ error: 'selectedRequirementId must be one of the conflict members' });
        return;
      }
    }

    // Build resolution evidence record (append-only — ADR-0001)
    const resolutionEvidence = await EvidenceRecord.create({
      projectId: project._id,
      sourceType: 'other',
      text: `Conflict resolution: ${resolution}`,
      fidelity: 'paraphrased',
      recordedByUserId: req.userId,
      capturedAt: new Date(),
    });

    // If a specific winning side was selected, create a confirmed requirement version
    let newRequirement = null;
    if (selectedRequirementId || customText) {
      const baseReqId = selectedRequirementId
        ? selectedRequirementId
        : conflict.memberRequirementIds[0].toString();
      const baseReq = await Requirement.findById(baseReqId);

      if (baseReq) {
        const resolvedText = customText ?? baseReq.text;
        newRequirement = await Requirement.create({
          projectId: project._id,
          analysisVersionId: baseReq.analysisVersionId,
          logicalRequirementId: baseReq.logicalRequirementId,
          versionNumber: baseReq.versionNumber + 1,
          text: resolvedText,
          requirementType: baseReq.requirementType,
          status: 'confirmed',
          evidenceTraces: baseReq.evidenceTraces,
          classificationReason: `Conflict resolved: ${resolution}`,
          lifecycleState: 'active',
          createdFrom: 'proposal',
          createdBy: req.userId,
          supersedesRequirementId: baseReq._id,
        });

        // Mark all conflict-member requirements as superseded (keep originals)
        await Requirement.updateMany(
          { _id: { $in: conflict.memberRequirementIds } },
          { lifecycleState: 'superseded', supersededById: newRequirement._id }
        );
      }
    }

    // Mark conflict resolved — record the resolution evidence ID
    conflict.resolutionStatus = 'resolved';
    conflict.resolutionRecordId = resolutionEvidence._id as mongoose.Types.ObjectId;
    await conflict.save();

    await AuditEvent.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      actorUserId: req.userId,
      eventType: 'conflict.resolved',
      targetType: 'conflict_group',
      targetId: conflict._id,
      changeMetadata: {
        resolutionEvidenceId: resolutionEvidence._id,
        selectedRequirementId: selectedRequirementId ?? null,
        newRequirementId: newRequirement?._id ?? null,
        summary: resolution.slice(0, 200),
      },
    });

    res.json({ conflict, resolutionEvidence, newRequirement });
  } catch (error) {
    if (error instanceof z.ZodError) { res.status(400).json({ error: 'Validation failed', details: error.errors }); return; }
    console.error('Resolve conflict error:', error);
    res.status(500).json({ error: 'Failed to resolve conflict' });
  }
});

// ─── GET /api/projects/:projectId/completeness ───────────────────────────────

router.get('/:projectId/completeness', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess((req.params.projectId as string), req.userId!);
    if (!project || !role) { res.status(404).json({ error: 'Project not found' }); return; }

    if (!project.currentAnalysisVersionId) {
      res.json({ results: [], checklist: [], summary: { satisfied: 0, mentioned_unclear: 0, in_conflict: 0, missing: 0, not_applicable: 0, total: 0 } });
      return;
    }

    const results = await CompletenessResult.find({
      projectId: project._id,
      analysisVersionId: project.currentAnalysisVersionId,
    }).sort({ evaluationStatus: 1 });

    const summary = {
      satisfied: results.filter((r) => r.evaluationStatus === 'satisfied').length,
      mentioned_unclear: results.filter((r) => r.evaluationStatus === 'mentioned_unclear').length,
      in_conflict: results.filter((r) => r.evaluationStatus === 'in_conflict').length,
      missing: results.filter((r) => r.evaluationStatus === 'missing').length,
      not_applicable: results.filter((r) => r.evaluationStatus === 'not_applicable').length,
      total: results.length,
    };

    // Attach checklist item metadata
    const category = project.confirmedCategory || project.categorySuggestion || '';
    const checklistItems = getChecklistForCategory(category);

    res.json({ results, checklist: checklistItems, summary, category });
  } catch (error) {
    console.error('Get completeness error:', error);
    res.status(500).json({ error: 'Failed to fetch completeness results' });
  }
});

// ─── POST /api/projects/:projectId/completeness/evaluate ─────────────────────
// Run completeness evaluation against current analysis version requirements.
// Idempotent — replaces existing results for the same analysisVersionId.

router.post('/:projectId/completeness/evaluate', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess((req.params.projectId as string), req.userId!, 'editor');
    if (!project || !role) { res.status(404).json({ error: 'Project not found or insufficient access' }); return; }

    if (!project.currentAnalysisVersionId) {
      res.status(422).json({ error: 'No analysis version found. Run analysis first.' });
      return;
    }

    const category = project.confirmedCategory || project.categorySuggestion || '';
    const checklistItems = getChecklistForCategory(category);

    if (checklistItems.length === 0) {
      res.json({ results: [], message: `No checklist defined for category "${category}"` });
      return;
    }

    const requirements = await Requirement.find({
      projectId: project._id,
      analysisVersionId: project.currentAnalysisVersionId,
      lifecycleState: 'active',
    });

    const evaluations = evaluateCompleteness(checklistItems, requirements, category);

    // Delete existing results for this version and replace
    await CompletenessResult.deleteMany({
      projectId: project._id,
      analysisVersionId: project.currentAnalysisVersionId,
    });

    const saved = await Promise.all(
      evaluations.map((ev) =>
        CompletenessResult.create({
          projectId: project._id,
          analysisVersionId: project.currentAnalysisVersionId,
          checklistItemKey: ev.checklistItemKey,
          checklistCategory: ev.checklistCategory,
          evaluationStatus: ev.evaluationStatus,
          supportingRequirementIds: ev.supportingRequirementIds,
          explanation: ev.explanation,
        })
      )
    );

    // Auto-generate clarification questions for actionable gaps (deduplication: skip if question already exists)
    const gaps = getActionableGaps(evaluations);
    let questionsCreated = 0;

    for (const gap of gaps) {
      if (gap.evaluationStatus === 'satisfied') continue;

      // Check for existing question covering this area
      const existingQuestion = await ClarificationQuestion.findOne({
        projectId: project._id,
        status: { $in: ['open', 'answered'] },
        questionText: { $regex: gap.item.area, $options: 'i' },
      });

      if (existingQuestion) continue;

      // Check if any confirmed requirement already answers this
      const alreadyAnswered = evaluations.find(
        (e) => e.checklistItemKey === gap.checklistItemKey && e.evaluationStatus === 'satisfied'
      );
      if (alreadyAnswered) continue;

      const { priority, priorityReason } = buildPriorityReason(gap.item);

      await ClarificationQuestion.create({
        projectId: project._id,
        questionText: gap.suggestedClientQuestion,
        linkedRequirementIds: gap.supportingRequirementIds,
        priority,
        priorityReason: priorityReason || gap.item.whyItMatters,
        status: 'open',
      });
      questionsCreated++;
    }

    const summary = {
      satisfied: saved.filter((r) => r.evaluationStatus === 'satisfied').length,
      mentioned_unclear: saved.filter((r) => r.evaluationStatus === 'mentioned_unclear').length,
      in_conflict: saved.filter((r) => r.evaluationStatus === 'in_conflict').length,
      missing: saved.filter((r) => r.evaluationStatus === 'missing').length,
      not_applicable: 0,
      total: saved.length,
    };

    res.json({ results: saved, summary, questionsCreated });
  } catch (error) {
    console.error('Completeness evaluation error:', error);
    res.status(500).json({ error: 'Completeness evaluation failed' });
  }
});

// ─── PATCH /api/projects/:projectId/completeness/:itemKey/not-applicable ─────
// Mark a checklist item as not applicable (editor+ only).

router.patch('/:projectId/completeness/:itemKey/not-applicable', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess((req.params.projectId as string), req.userId!, 'editor');
    if (!project || !role) { res.status(404).json({ error: 'Project not found or insufficient access' }); return; }

    const schema = z.object({ reason: z.string().min(1).max(500) });
    const { reason } = schema.parse(req.body);

    const updated = await CompletenessResult.findOneAndUpdate(
      {
        projectId: project._id,
        analysisVersionId: project.currentAnalysisVersionId,
        checklistItemKey: (req.params.itemKey as string),
      },
      {
        evaluationStatus: 'not_applicable',
        notApplicableReason: reason,
        markedNotApplicableBy: req.userId,
        markedNotApplicableAt: new Date(),
      },
      { new: true }
    );

    if (!updated) {
      res.status(404).json({ error: 'Checklist item result not found' });
      return;
    }

    res.json({ result: updated });
  } catch (error) {
    if (error instanceof z.ZodError) { res.status(400).json({ error: 'Validation failed', details: error.errors }); return; }
    res.status(500).json({ error: 'Failed to mark not applicable' });
  }
});

// ─── GET /api/projects/:projectId/suggestions ─────────────────────────────────
// Returns AI suggestions for all unclear requirements in the current analysis.

router.get('/:projectId/suggestions', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess((req.params.projectId as string), req.userId!);
    if (!project || !role) { res.status(404).json({ error: 'Project not found' }); return; }

    const suggestions = await AISuggestion.find({ projectId: project._id })
      .sort({ createdAt: -1 });

    res.json({ suggestions });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch suggestions' });
  }
});

// ─── POST /api/projects/:projectId/suggestions/generate ───────────────────────
// Generate AI suggestions for all unclear requirements that don't yet have pending suggestions.

router.post('/:projectId/suggestions/generate', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess((req.params.projectId as string), req.userId!, 'editor');
    if (!project || !role) { res.status(404).json({ error: 'Project not found or insufficient access' }); return; }

    const workspace = await Workspace.findById(project.workspaceId);
    if (!workspace?.aiProcessingConsent?.enabled) {
      res.status(422).json({ error: 'AI processing is not enabled for this workspace.' });
      return;
    }

    if (!project.currentAnalysisVersionId) {
      res.status(422).json({ error: 'No analysis found. Run analysis first.' });
      return;
    }

    const unclearRequirements = await Requirement.find({
      projectId: project._id,
      analysisVersionId: project.currentAnalysisVersionId,
      status: 'unclear',
      lifecycleState: 'active',
    });

    if (unclearRequirements.length === 0) {
      res.json({ suggestions: [], message: 'No unclear requirements found.' });
      return;
    }

    // Get original evidence text
    const originalEvidence = await EvidenceRecord.findOne({
      projectId: project._id,
      sourceType: 'original_request',
    });

    if (!originalEvidence) {
      res.status(422).json({ error: 'Original request evidence not found.' });
      return;
    }

    const category = project.confirmedCategory || project.categorySuggestion || 'Unknown';
    const provider = new GroqProvider();
    const created: InstanceType<typeof AISuggestion>[] = [];
    const skipped: string[] = [];

    for (const req_item of unclearRequirements) {
      // Skip if pending suggestions already exist for this requirement
      const existingPending = await AISuggestion.countDocuments({
        requirementId: req_item._id,
        reviewState: 'pending',
      });
      if (existingPending > 0) {
        skipped.push(req_item._id.toString());
        continue;
      }

      try {
        const result = await provider.interpretRequirement({
          requirementText: req_item.text,
          originalSourceText: originalEvidence.text,
          category,
        });

        for (const s of result.suggestions) {
          if (!s.interpretation.trim()) continue;
          const suggestion = await AISuggestion.create({
            projectId: project._id,
            requirementId: req_item._id,
            originalRequirementText: req_item.text,
            suggestedInterpretation: s.interpretation,
            explanation: s.explanation || 'AI-proposed interpretation.',
            assumptions: s.assumptions ?? [],
            confidence: s.confidence,
            reviewState: 'pending',
          });
          created.push(suggestion);
        }
      } catch (aiErr) {
        console.error(`Interpretation failed for requirement ${req_item._id}:`, aiErr);
        // Non-fatal — continue with other requirements
      }
    }

    await AuditEvent.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      actorUserId: req.userId,
      eventType: 'suggestions.generated',
      targetType: 'project',
      targetId: project._id,
      changeMetadata: { created: created.length, skipped: skipped.length },
    });

    res.status(201).json({ suggestions: created, skipped: skipped.length });
  } catch (error) {
    console.error('Generate suggestions error:', error);
    res.status(500).json({ error: 'Failed to generate suggestions' });
  }
});

// ─── POST /api/projects/:projectId/suggestions/:suggestionId/review ───────────
// Accept, reject, or escalate a suggestion (editor+ only).
// Accepting creates a RequirementProposal (pending owner approval).

const reviewSchema = z.object({
  action: z.enum(['accepted', 'rejected', 'ask_client']),
  reviewNote: z.string().max(1000).optional(),
  // For accepted: the proposed interpretation text (may differ from suggestion)
  proposedValue: z.string().min(1).optional(),
});

router.post('/:projectId/suggestions/:suggestionId/review', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess((req.params.projectId as string), req.userId!, 'editor');
    if (!project || !role) { res.status(404).json({ error: 'Project not found or insufficient access' }); return; }

    if (!mongoose.Types.ObjectId.isValid((req.params.suggestionId as string))) {
      res.status(400).json({ error: 'Invalid suggestion ID' });
      return;
    }

    const suggestion = await AISuggestion.findOne({
      _id: (req.params.suggestionId as string),
      projectId: project._id,
    });

    if (!suggestion) {
      res.status(404).json({ error: 'Suggestion not found' });
      return;
    }

    if (suggestion.reviewState !== 'pending') {
      res.status(409).json({ error: `Suggestion has already been reviewed (state: ${suggestion.reviewState})` });
      return;
    }

    const { action, reviewNote, proposedValue } = reviewSchema.parse(req.body);

    suggestion.reviewState = action;
    suggestion.reviewedBy = new mongoose.Types.ObjectId(req.userId);
    suggestion.reviewedAt = new Date();
    if (reviewNote) suggestion.reviewNote = reviewNote;

    let proposal: InstanceType<typeof RequirementProposal> | null = null;

    if (action === 'accepted') {
      // Create a RequirementProposal — does NOT auto-confirm anything
      const interpretationText = proposedValue?.trim() || suggestion.suggestedInterpretation;

      proposal = await RequirementProposal.create({
        baseRequirementId: suggestion.requirementId,
        projectId: project._id,
        proposedValue: interpretationText,
        reason: `AI interpretation accepted by reviewer. ${suggestion.explanation}`,
        createdBy: req.userId,
        supportingEvidenceRecordIds: [],
        status: 'pending',
      });

      suggestion.resultingProposalId = proposal._id as mongoose.Types.ObjectId;

      // If the action is ask_client, generate a clarification question
    } else if (action === 'ask_client') {
      const existingQ = await ClarificationQuestion.findOne({
        projectId: project._id,
        status: 'open',
        $or: [
          { questionText: { $regex: suggestion.originalRequirementText.slice(0, 30), $options: 'i' } },
          { linkedRequirementIds: suggestion.requirementId },
        ],
      });

      if (!existingQ) {
        await ClarificationQuestion.create({
          projectId: project._id,
          questionText: `Could you clarify what you mean by: "${suggestion.originalRequirementText}"? Specifically, we need to understand what level of detail you expect.`,
          linkedRequirementIds: [suggestion.requirementId],
          priority: 'important',
          priorityReason: 'The requirement is ambiguous and needs client clarification before an interpretation can be accepted.',
          status: 'open',
        });
      }
    }

    await suggestion.save();

    await AuditEvent.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      actorUserId: req.userId,
      eventType: `suggestion.${action}`,
      targetType: 'ai_suggestion',
      targetId: suggestion._id,
      changeMetadata: { proposalId: proposal?._id },
    });

    res.json({ suggestion, proposal });
  } catch (error) {
    if (error instanceof z.ZodError) { res.status(400).json({ error: 'Validation failed', details: error.errors }); return; }
    console.error('Review suggestion error:', error);
    res.status(500).json({ error: 'Failed to review suggestion' });
  }
});

// ─── PATCH /api/projects/:projectId/suggestions/:suggestionId ─────────────────
// Edit a pending suggestion's interpretation before accepting (editor+ only).

router.patch('/:projectId/suggestions/:suggestionId', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess((req.params.projectId as string), req.userId!, 'editor');
    if (!project || !role) { res.status(404).json({ error: 'Project not found or insufficient access' }); return; }

    const schema = z.object({
      suggestedInterpretation: z.string().min(1).max(2000),
    });
    const { suggestedInterpretation } = schema.parse(req.body);

    const suggestion = await AISuggestion.findOneAndUpdate(
      { _id: (req.params.suggestionId as string), projectId: project._id, reviewState: 'pending' },
      { suggestedInterpretation },
      { new: true }
    );

    if (!suggestion) {
      res.status(404).json({ error: 'Pending suggestion not found' });
      return;
    }

    res.json({ suggestion });
  } catch (error) {
    if (error instanceof z.ZodError) { res.status(400).json({ error: 'Validation failed', details: error.errors }); return; }
    res.status(500).json({ error: 'Failed to update suggestion' });
  }
});

// ─── GET /api/projects/:projectId/proposals ───────────────────────────────────
// List all proposals for a project (viewer+).
// NOTE: approve/reject live exclusively in projects.ts to avoid duplication.

router.get('/:projectId/proposals', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess((req.params.projectId as string), req.userId!);
    if (!project || !role) { res.status(404).json({ error: 'Project not found' }); return; }

    const statusFilter = req.query.status as string | undefined;
    const filter: Record<string, unknown> = { projectId: project._id };
    if (statusFilter && ['pending', 'approved', 'rejected', 'withdrawn'].includes(statusFilter)) {
      filter.status = statusFilter;
    }

    const proposals = await RequirementProposal.find(filter).sort({ createdAt: -1 });
    res.json({ proposals });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch proposals' });
  }
});

// ─── GET /api/projects/:projectId/domain-checklist ────────────────────────────
// Returns checklist definitions for the project's confirmed category.

router.get('/:projectId/domain-checklist', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { project, role } = await getProjectWithAccess((req.params.projectId as string), req.userId!);
    if (!project || !role) { res.status(404).json({ error: 'Project not found' }); return; }

    const category = project.confirmedCategory || project.categorySuggestion || '';
    const items = getChecklistForCategory(category);

    res.json({ category, items });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch domain checklist' });
  }
});

// ─── GET /api/domain-checklists ───────────────────────────────────────────────
// Returns all available checklist definitions (public, no auth required for discovery).

router.get('/domain-checklists/all', async (_req, res: Response): Promise<void> => {
  const categories = Object.entries(DOMAIN_CHECKLISTS)
    .filter(([k]) => !['website', 'saas', 'ecommerce'].includes(k)) // skip lowercase aliases
    .map(([, v]) => ({ category: v.category, itemCount: v.items.length, items: v.items }));
  res.json({ categories });
});

export default router;
