/**
 * Completeness Engine — Phase 3
 *
 * Evaluates domain checklist items against a set of extracted requirements.
 * Produces CompletenessResult records for each checklist item.
 *
 * Invariants:
 *  - A missing checklist item is a decision gap, NOT a confirmed requirement.
 *  - Requirements with status 'missing' have no evidence traces.
 *  - Existing confirmed requirements prevent duplicate missing-decision entries.
 *  - priority reasons are NEVER empty.
 */

import mongoose from 'mongoose';
import { IRequirement } from '../../models/Requirement.js';
import { CompletenessStatus, ChecklistItem, buildPriorityReason } from './domainChecklists.js';

export interface ChecklistEvaluation {
  checklistItemKey: string;
  checklistCategory: string;
  item: ChecklistItem;
  evaluationStatus: CompletenessStatus;
  supportingRequirementIds: mongoose.Types.ObjectId[];
  explanation: string;
  priority: 'blocker' | 'important' | 'optional';
  priorityReason: string;
  suggestedClientQuestion: string;
}

/**
 * Returns true if any requirement text meaningfully covers the checklist item.
 * Uses keyword matching against the item's area, key words, and question text.
 */
function requirementCoversItem(req: IRequirement, item: ChecklistItem): boolean {
  const haystack = req.text.toLowerCase() + ' ' + req.classificationReason.toLowerCase();

  // Build keywords from the item key (e.g. 'payment-provider' → ['payment', 'provider'])
  const keyWords = item.key.replace(/-/g, ' ').split(' ').filter((w) => w.length > 3);
  const areaWords = item.area.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  const questionWords = item.question
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .split(' ')
    .filter((w) => w.length > 4);

  const allKeywords = [...new Set([...keyWords, ...areaWords, ...questionWords])];

  // A requirement covers the item if it contains at least 2 of the keywords
  // (or 1 keyword if the item key appears directly)
  const directKeyMatch = haystack.includes(item.key.replace(/-/g, ' '));
  if (directKeyMatch) return true;

  const matchCount = allKeywords.filter((kw) => haystack.includes(kw)).length;
  return matchCount >= 2;
}

/**
 * Evaluate all checklist items against the given requirements.
 * Returns one evaluation per checklist item.
 */
export function evaluateCompleteness(
  items: ChecklistItem[],
  requirements: IRequirement[],
  category: string
): ChecklistEvaluation[] {
  return items.map((item) => {
    // Find requirements that relate to this checklist item
    const related = requirements.filter((r) => requirementCoversItem(r, item));

    let evaluationStatus: CompletenessStatus;
    let explanation: string;

    if (related.length === 0) {
      evaluationStatus = 'missing';
      explanation = `No requirement in the analysis addresses the ${item.area} decision area. ${item.whyItMatters}`;
    } else {
      const hasConfirmed = related.some((r) => r.status === 'confirmed');
      const hasUnclear = related.some((r) => r.status === 'unclear');
      const hasConflict = related.some((r) => r.status === 'conflict');

      if (hasConflict) {
        evaluationStatus = 'in_conflict';
        explanation = `A conflicting requirement was found for the ${item.area} area. Resolution is needed before this decision can be considered settled.`;
      } else if (hasConfirmed) {
        evaluationStatus = 'satisfied';
        explanation = `The ${item.area} decision is addressed by a confirmed requirement.`;
      } else if (hasUnclear) {
        evaluationStatus = 'mentioned_unclear';
        explanation = `The ${item.area} area is mentioned but the requirement is unclear. Clarification is needed.`;
      } else {
        // All related requirements are 'missing' status
        evaluationStatus = 'missing';
        explanation = `The ${item.area} decision area was identified as missing information.`;
      }
    }

    const { priority, priorityReason } = buildPriorityReason(item);

    return {
      checklistItemKey: item.key,
      checklistCategory: category,
      item,
      evaluationStatus,
      supportingRequirementIds: related.map((r) => r._id as mongoose.Types.ObjectId),
      explanation,
      priority,
      priorityReason,
      suggestedClientQuestion: item.question,
    };
  });
}

/**
 * Returns evaluations that represent gaps (missing, unclear, conflict).
 * Excludes satisfied and not_applicable items.
 * Deduplicates: if a satisfied result exists for the same key, exclude it.
 */
export function getActionableGaps(evaluations: ChecklistEvaluation[]): ChecklistEvaluation[] {
  const satisfiedKeys = new Set(
    evaluations.filter((e) => e.evaluationStatus === 'satisfied').map((e) => e.checklistItemKey)
  );

  return evaluations.filter(
    (e) =>
      e.evaluationStatus !== 'satisfied' &&
      e.evaluationStatus !== 'not_applicable' &&
      !satisfiedKeys.has(e.checklistItemKey)
  );
}
