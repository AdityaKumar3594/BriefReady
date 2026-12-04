// ADR-0001: exact evidence trace validation
// Offset convention: UTF-16 code units, zero-based, end-exclusive

import { Requirement, EvidenceTrace } from './types.js';

export class EvidenceValidationError extends Error {
  constructor(
    message: string,
    public readonly requirementText: string,
    public readonly trace: EvidenceTrace
  ) {
    super(message);
    this.name = 'EvidenceValidationError';
  }
}

export function validateEvidenceTrace(
  sourceText: string,
  trace: EvidenceTrace,
  requirementText: string
): void {
  const { evidenceQuote, startOffset, endOffset } = trace;

  // Check offset bounds
  if (startOffset < 0) {
    throw new EvidenceValidationError(
      `startOffset must be >= 0 (got ${startOffset})`,
      requirementText,
      trace
    );
  }

  if (endOffset > sourceText.length) {
    throw new EvidenceValidationError(
      `endOffset ${endOffset} exceeds source length ${sourceText.length}`,
      requirementText,
      trace
    );
  }

  if (startOffset >= endOffset) {
    throw new EvidenceValidationError(
      `startOffset ${startOffset} must be < endOffset ${endOffset}`,
      requirementText,
      trace
    );
  }

  // Extract substring using UTF-16 slice
  const extractedText = sourceText.slice(startOffset, endOffset);

  // Exact match required (ADR-0001)
  if (extractedText !== evidenceQuote) {
    throw new EvidenceValidationError(
      `Evidence quote does not match source text. Expected: "${extractedText}", got: "${evidenceQuote}"`,
      requirementText,
      trace
    );
  }
}

export function validateRequirement(sourceText: string, requirement: Requirement): void {
  const { status, evidenceTraces, text } = requirement;

  // ADR-0002: Confirmed and Unclear must have evidence
  if (status === 'confirmed' || status === 'unclear') {
    if (!evidenceTraces || evidenceTraces.length === 0) {
      throw new EvidenceValidationError(
        `Requirements with status "${status}" must have at least one evidence trace`,
        text,
        {} as EvidenceTrace
      );
    }

    for (const trace of evidenceTraces) {
      validateEvidenceTrace(sourceText, trace, text);
    }
  }

  // ADR-0001: Missing requirements must not have fabricated evidence
  if (status === 'missing') {
    if (evidenceTraces && evidenceTraces.length > 0) {
      throw new EvidenceValidationError(
        'Requirements with status "missing" must not have evidence traces (would be fabricated)',
        text,
        evidenceTraces[0]
      );
    }
  }

  // Conflict requirements should have multiple traces or be grouped properly
  if (status === 'conflict') {
    if (!evidenceTraces || evidenceTraces.length === 0) {
      throw new EvidenceValidationError(
        'Conflict requirements should have evidence from conflicting sources',
        text,
        {} as EvidenceTrace
      );
    }
  }
}
