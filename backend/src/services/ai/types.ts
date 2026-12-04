// ADR-0004: external AI with per-switch fallback consent
// Validation occurs after model returns, not inside provider adapter

import { z } from 'zod';

// Evidence trace validation schema
export const evidenceTraceSchema = z.object({
  sourceRecordId: z.string(),
  evidenceQuote: z.string(),
  startOffset: z.number().int().nonnegative(),
  endOffset: z.number().int().nonnegative(),
});

export const requirementSchema = z.object({
  text: z.string().min(1),
  status: z.enum(['confirmed', 'unclear', 'conflict', 'missing']),
  evidenceTraces: z.array(evidenceTraceSchema),
  classificationReason: z.string(),
  requirementType: z.string().optional(),
  aiConfidenceEstimate: z.number().min(0).max(1).optional(),
  needsReview: z.boolean().optional(),
});

export const conflictGroupSchema = z.object({
  memberRequirementIndices: z.array(z.number().int().nonnegative()),
  explanation: z.string(),
});

export const clarificationQuestionSchema = z.object({
  questionText: z.string(),
  linkedRequirementIndices: z.array(z.number().int().nonnegative()),
  priority: z.enum(['blocker', 'important', 'optional']),
  priorityReason: z.string(),
});

export const categorySchema = z.object({
  suggestedCategory: z.string(),
  confidence: z.number().min(0).max(1),
  rationale: z.string(),
});

export const analysisSchema = z.object({
  requirements: z.array(requirementSchema),
  conflictGroups: z.array(conflictGroupSchema).optional(),
  clarificationQuestions: z.array(clarificationQuestionSchema).optional(),
});

export type EvidenceTrace = z.infer<typeof evidenceTraceSchema>;
export type Requirement = z.infer<typeof requirementSchema>;
export type ConflictGroup = z.infer<typeof conflictGroupSchema>;
export type ClarificationQuestion = z.infer<typeof clarificationQuestionSchema>;
export type CategorySuggestion = z.infer<typeof categorySchema>;
export type AnalysisResult = z.infer<typeof analysisSchema>;

export interface AnalysisInput {
  originalRequest: string;
  evidenceRecordId: string;
  category?: string;
  categoryChecklist?: string[];
}

export interface CategoryInput {
  requestText: string;
}

export interface AnalysisProvider {
  id: string;
  modelId: string;
  suggestCategory(input: CategoryInput): Promise<unknown>;
  analyzeRequest(input: AnalysisInput): Promise<unknown>;
}
