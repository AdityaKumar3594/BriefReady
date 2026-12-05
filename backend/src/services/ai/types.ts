// ADR-0004: external AI with per-switch fallback consent
// Validation occurs after model returns, not inside provider adapter

import { z } from 'zod';

const statusSchema = z
  .string()
  .transform((s) => s.toLowerCase().trim())
  .pipe(z.enum(['confirmed', 'unclear', 'conflict', 'missing']));

const prioritySchema = z
  .string()
  .transform((s) => s.toLowerCase().trim())
  .pipe(z.enum(['blocker', 'important', 'optional']));

function clampConfidence(n: number): number {
  if (n > 1) return Math.min(1, n / 100);
  if (n < 0) return 0;
  return n;
}

// Evidence trace validation schema
export const evidenceTraceSchema = z.object({
  sourceRecordId: z.string().optional().default(''),
  evidenceQuote: z.string().optional().default(''),
  startOffset: z.coerce.number().int().nonnegative().optional().default(0),
  endOffset: z.coerce.number().int().nonnegative().optional().default(0),
});

export const requirementSchema = z.object({
  text: z.string().min(1),
  status: statusSchema,
  evidenceTraces: z.array(evidenceTraceSchema).optional().default([]),
  classificationReason: z.string().optional().default(''),
  requirementType: z.string().optional(),
  aiConfidenceEstimate: z
    .coerce.number()
    .transform(clampConfidence)
    .optional()
    .catch(undefined),
  needsReview: z.boolean().optional(),
});

export const conflictGroupSchema = z.object({
  memberRequirementIndices: z.array(z.coerce.number().int().nonnegative()),
  explanation: z.string().optional().default(''),
});

export const clarificationQuestionSchema = z.object({
  questionText: z.string(),
  linkedRequirementIndices: z.array(z.coerce.number().int().nonnegative()).optional().default([]),
  priority: prioritySchema.catch('important'),
  priorityReason: z.string().optional().default(''),
});

export const categorySchema = z.object({
  suggestedCategory: z.string(),
  confidence: z.coerce.number().transform(clampConfidence),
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

export interface InterpretationInput {
  requirementText: string;
  originalSourceText: string;
  category?: string;
}

export interface InterpretationSuggestion {
  interpretation: string;
  explanation: string;
  assumptions: string[];
  confidence: number;
}

export interface InterpretationResult {
  suggestions: InterpretationSuggestion[];
}

export interface AnalysisProvider {
  id: string;
  modelId: string;
  suggestCategory(input: CategoryInput): Promise<unknown>;
  analyzeRequest(input: AnalysisInput): Promise<unknown>;
  interpretRequirement(input: InterpretationInput): Promise<InterpretationResult>;
}
