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

function longestContainedSubstring(source: string, hint: string, minLen: number): string | null {
  const needle = hint.trim();
  if (!needle) return null;
  if (source.includes(needle)) return needle;
  const max = Math.min(needle.length, 240);
  for (let len = max; len >= minLen; len--) {
    for (let i = 0; i + len <= needle.length; i++) {
      const sub = needle.slice(i, i + len);
      if (source.includes(sub)) return sub;
    }
  }
  return null;
}

function locateInSource(sourceText: string, quote: string, startOffset?: number, endOffset?: number): {
  evidenceQuote: string;
  startOffset: number;
  endOffset: number;
} | null {
  let q = quote.trim();
  if ((q.startsWith('"') && q.endsWith('"')) || (q.startsWith("'") && q.endsWith("'"))) {
    q = q.slice(1, -1);
  }

  if (q && sourceText.includes(q)) {
    const start = sourceText.indexOf(q);
    return { evidenceQuote: q, startOffset: start, endOffset: start + q.length };
  }

  if (
    typeof startOffset === 'number' &&
    typeof endOffset === 'number' &&
    startOffset >= 0 &&
    endOffset <= sourceText.length &&
    startOffset < endOffset &&
    endOffset - startOffset >= 12
  ) {
    const extracted = sourceText.slice(startOffset, endOffset);
    if (q && (extracted === q || extracted.includes(q) || q.includes(extracted))) {
      const evidenceQuote = extracted.includes(q) && q ? q : extracted;
      const start = sourceText.indexOf(evidenceQuote);
      if (start !== -1) {
        return { evidenceQuote, startOffset: start, endOffset: start + evidenceQuote.length };
      }
    }
  }

  const contained = longestContainedSubstring(sourceText, q, 8);
  if (contained) {
    const start = sourceText.indexOf(contained);
    return { evidenceQuote: contained, startOffset: start, endOffset: start + contained.length };
  }

  return null;
}

function repairTrace(sourceText: string, trace: EvidenceTrace): EvidenceTrace | null {
  const located = locateInSource(sourceText, trace.evidenceQuote, trace.startOffset, trace.endOffset);
  if (!located) return null;
  return {
    ...trace,
    evidenceQuote: located.evidenceQuote,
    startOffset: located.startOffset,
    endOffset: located.endOffset,
  };
}

/** Fix model offsets / paraphrased quotes so traces match the source exactly (ADR-0001). */
export function repairRequirementEvidence(sourceText: string, requirement: Requirement): Requirement {
  if (requirement.status === 'missing') {
    return { ...requirement, evidenceTraces: [] };
  }

  const repaired = (requirement.evidenceTraces ?? [])
    .map((trace) => repairTrace(sourceText, trace))
    .filter((trace): trace is EvidenceTrace => trace !== null);

  if (repaired.length === 0 && (requirement.status === 'confirmed' || requirement.status === 'unclear' || requirement.status === 'conflict')) {
    const fallback = locateInSource(sourceText, requirement.text);
    if (fallback) {
      repaired.push({
        sourceRecordId: '',
        evidenceQuote: fallback.evidenceQuote,
        startOffset: fallback.startOffset,
        endOffset: fallback.endOffset,
      });
    }
  }

  return { ...requirement, evidenceTraces: repaired };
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
