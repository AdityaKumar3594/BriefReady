import Groq from 'groq-sdk';
import { AnalysisProvider, AnalysisInput, CategoryInput, InterpretationInput, InterpretationResult } from './types.js';

// ─── Prompts ────────────────────────────────────────────────────────────────

const CATEGORY_SYSTEM = `You are a requirements analyst. Your only job is to output a single JSON object — no markdown, no code fences, no thinking tags, no prose before or after the JSON.

Output this exact shape:
{"suggestedCategory":"<name>","confidence":<0.0-1.0>,"rationale":"<one sentence>"}

Available categories: "E-commerce", "Portfolio website", "Website", "SaaS", "Mobile app", "API", "Custom software", "Corporate website", "Marketplace", "Dashboard/Analytics tool", "Internal tool", "Other"`;

// Compact schema — fits in the 1000 OTPM limit on the free Groq tier.
// Fields are intentionally minimal; the route normalises them to full schema.
const ANALYSIS_SYSTEM = `You are a requirements analyst. Output ONLY a JSON object — no markdown, no code fences, no thinking tags, no prose.

Rules:
- Split compound statements into atomic requirements.
- status: confirmed | unclear | conflict | missing
- confirmed/unclear/conflict: set evidenceQuote to the exact verbatim substring from the request; set startOffset/endOffset (zero-based, end-exclusive).
- missing: set evidenceQuote to "" and both offsets to 0.
- Keep the JSON complete and closed. Prefer fewer items over truncated JSON.

Output this exact shape:
{"requirements":[{"text":"string","status":"confirmed","evidenceQuote":"exact substring","startOffset":0,"endOffset":5,"type":"functional","reason":"brief","confidence":0.9}],"questions":[{"q":"string","priority":"blocker|important|optional"}]}`;

// Interpretation prompt for unclear requirements (Phase 3)
const INTERPRETATION_SYSTEM = `You are a requirements analyst. Given an ambiguous requirement, propose concrete specific interpretations.
Output ONLY a JSON object — no markdown, no code fences, no thinking tags, no prose.

Rules:
- Each suggestion must be a concrete, implementable interpretation of the ambiguous wording.
- Do NOT invent features the client did not hint at.
- List any assumptions explicitly.
- Keep suggestions distinct from each other.
- Output 2–4 suggestions maximum.

Output this exact shape:
{"suggestions":[{"interpretation":"string","explanation":"one sentence why this interpretation fits","assumptions":["assumption 1"],"confidence":0.85}]}`;

// ─── JSON extraction ─────────────────────────────────────────────────────────

function stripWrappers(raw: string): string {
  let s = raw.replace(/^\uFEFF/, '').trim();
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, '');
  s = s.replace(/<thought>[\s\S]*?<\/thought>/gi, '');
  s = s.replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, '');
  const answerMatch = s.match(/<answer>([\s\S]*?)<\/answer>/i);
  if (answerMatch) s = answerMatch[1];
  s = s.replace(/```(?:json)?/gi, '');
  return s.trim();
}

function stripTrailingCommas(s: string): string {
  return s.replace(/,\s*([}\]])/g, '$1');
}

function tryParseJson(s: string): unknown | undefined {
  const cleaned = stripTrailingCommas(
    s.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'")
  );
  try {
    return JSON.parse(cleaned);
  } catch {
    try {
      return JSON.parse(s);
    } catch {
      return undefined;
    }
  }
}

/** Close an incomplete JSON object/array by finishing open strings and brackets. */
function closeTruncatedJson(fragment: string): string | null {
  const start = fragment.search(/[\[{]/);
  if (start === -1) return null;
  let s = fragment.slice(start);

  let inString = false;
  let escape = false;
  const stack: string[] = [];

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      if (escape) {
        escape = false;
        continue;
      }
      if (c === '\\') {
        escape = true;
        continue;
      }
      if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      inString = true;
      continue;
    }
    if (c === '{') stack.push('}');
    else if (c === '[') stack.push(']');
    else if (c === '}' || c === ']') {
      if (stack.length && stack[stack.length - 1] === c) stack.pop();
    }
  }

  if (escape) s += ' ';
  if (inString) s += '"';
  s = s.replace(/,\s*$/, '');
  while (stack.length) s += stack.pop();
  return s;
}

function balancedSlice(s: string, start: number): string | null {
  const open = s[start];
  if (open !== '{' && open !== '[') return null;
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      if (escape) {
        escape = false;
        continue;
      }
      if (c === '\\') {
        escape = true;
        continue;
      }
      if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      inString = true;
      continue;
    }
    if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

function isAnalysisOrCategory(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const o = value as Record<string, unknown>;
  return Array.isArray(o.requirements) || typeof o.suggestedCategory === 'string';
}

function pickParsedJson(candidates: unknown[]): unknown | undefined {
  return candidates.find(isAnalysisOrCategory) ?? candidates[0];
}

/** Pull the first valid JSON value out of a model response string. */
export function extractJson(raw: string): unknown {
  const s = stripWrappers(raw);

  const direct = tryParseJson(s);
  if (direct !== undefined) return direct;

  const closed = closeTruncatedJson(s);
  if (closed) {
    const parsed = tryParseJson(closed);
    if (parsed !== undefined && isAnalysisOrCategory(parsed)) return parsed;
  }

  const candidates: unknown[] = [];
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '{' && s[i] !== '[') continue;
    const slice = balancedSlice(s, i);
    if (slice) {
      const parsed = tryParseJson(slice);
      if (parsed !== undefined) candidates.push(parsed);
    }
  }
  if (closed) {
    const parsed = tryParseJson(closed);
    if (parsed !== undefined) candidates.push(parsed);
  }

  const best = pickParsedJson(candidates);
  if (best !== undefined) return best;

  throw new Error(
    `Model did not return valid JSON. First 300 chars: ${raw.slice(0, 300)}`
  );
}

function unwrapAnalysis(parsed: unknown): unknown {
  if (Array.isArray(parsed)) {
    return { requirements: parsed, conflictGroups: [], clarificationQuestions: [] };
  }
  if (parsed && typeof parsed === 'object') {
    const o = parsed as Record<string, unknown>;
    if (Array.isArray(o.requirements)) return parsed;
    for (const key of ['analysis', 'data', 'result', 'output']) {
      const inner = o[key];
      if (inner && typeof inner === 'object' && Array.isArray((inner as { requirements?: unknown }).requirements)) {
        return inner;
      }
    }
  }
  return parsed;
}

/**
 * Extract message content from a Groq completion choice.
 * Reasoning models sometimes put the answer in message.content and
 * reasoning in message.reasoning, or mix <think> tags into content.
 */
function extractContent(choice: Groq.Chat.Completions.ChatCompletion.Choice): string[] {
  const content = choice.message?.content?.trim() ?? '';
  const reasoning = (choice.message as unknown as { reasoning?: string }).reasoning?.trim() ?? '';
  const candidates: string[] = [];
  if (content) candidates.push(content);
  if (reasoning) candidates.push(reasoning);
  if (content && reasoning) candidates.push(`${content}\n${reasoning}`);
  return candidates;
}

function parseFromChoice(choice: Groq.Chat.Completions.ChatCompletion.Choice, label: string): unknown {
  const candidates = extractContent(choice);
  if (!candidates.length) {
    throw new Error(
      `Empty response from Groq (${label}). finish_reason=${choice?.finish_reason}`
    );
  }
  let lastError: Error | undefined;
  for (const text of candidates) {
    try {
      return extractJson(text);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError ?? new Error(`Model did not return valid JSON (${label})`);
}

// ─── Schema normalisation ────────────────────────────────────────────────────

/**
 * The compact prompt returns a flat shape per requirement (evidenceQuote,
 * startOffset, endOffset directly on the object) and a `questions` array.
 * This converts it to the full analysisSchema shape that the route expects.
 */
function normaliseAnalysis(parsed: unknown, evidenceRecordId: string): unknown {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return parsed;
  const o = parsed as Record<string, unknown>;

  // Normalise requirements
  const rawReqs = Array.isArray(o.requirements) ? o.requirements : [];
  const requirements = rawReqs.map((r: unknown) => {
    if (!r || typeof r !== 'object') return r;
    const req = r as Record<string, unknown>;

    // Build evidenceTraces from flat fields if not already nested
    let evidenceTraces: unknown[] = [];
    if (Array.isArray(req.evidenceTraces)) {
      evidenceTraces = req.evidenceTraces;
    } else {
      const quote = typeof req.evidenceQuote === 'string' ? req.evidenceQuote : '';
      const start = typeof req.startOffset === 'number' ? req.startOffset : 0;
      const end = typeof req.endOffset === 'number' ? req.endOffset : 0;
      const isMissing = req.status === 'missing';
      if (!isMissing && quote) {
        evidenceTraces = [{ sourceRecordId: evidenceRecordId, evidenceQuote: quote, startOffset: start, endOffset: end }];
      }
    }

    return {
      text: req.text ?? '',
      status: req.status ?? 'unclear',
      evidenceTraces,
      classificationReason: req.reason ?? req.classificationReason ?? '',
      requirementType: req.type ?? req.requirementType ?? 'functional',
      aiConfidenceEstimate: req.confidence ?? req.aiConfidenceEstimate ?? 0.8,
      needsReview: req.needsReview ?? false,
    };
  });

  // Normalise questions: compact uses `q`, full uses `questionText`
  const rawQs = Array.isArray(o.questions) ? o.questions
    : Array.isArray(o.clarificationQuestions) ? o.clarificationQuestions
    : [];
  const clarificationQuestions = rawQs.map((q: unknown, idx: number) => {
    if (!q || typeof q !== 'object') return q;
    const qs = q as Record<string, unknown>;
    return {
      questionText: qs.q ?? qs.questionText ?? '',
      linkedRequirementIndices: Array.isArray(qs.linkedRequirementIndices) ? qs.linkedRequirementIndices : [idx],
      priority: qs.priority ?? 'important',
      priorityReason: qs.priorityReason ?? '',
    };
  });

  return {
    requirements,
    conflictGroups: Array.isArray(o.conflictGroups) ? o.conflictGroups : [],
    clarificationQuestions,
  };
}

// ─── Provider ────────────────────────────────────────────────────────────────

export class GroqProvider implements AnalysisProvider {
  public readonly id = 'groq';
  public readonly modelId: string;
  private readonly client: Groq;

  constructor() {
    if (!process.env.GROQ_API_KEY) {
      throw new Error('GROQ_API_KEY environment variable is required');
    }
    this.client = new Groq({ apiKey: process.env.GROQ_API_KEY });
    this.modelId = process.env.GROQ_MODEL || 'qwen/qwen3-8b';
  }

  private async complete(
    messages: Groq.Chat.Completions.ChatCompletionMessageParam[],
    jsonMode: boolean
  ): Promise<Groq.Chat.Completions.ChatCompletion> {
    try {
      return await this.client.chat.completions.create({
        model: this.modelId,
        messages,
        temperature: 0.1,
        max_tokens: 950,
        ...(jsonMode ? { response_format: { type: 'json_object' as const } } : {}),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (jsonMode && /response_format|json_object|json mode|invalid/i.test(message)) {
        return this.complete(messages, false);
      }
      throw err;
    }
  }

  async suggestCategory(input: CategoryInput): Promise<unknown> {
    const response = await this.complete(
      [
        { role: 'system', content: CATEGORY_SYSTEM },
        { role: 'user', content: `Project request:\n\n${input.requestText}` },
      ],
      true
    );

    return parseFromChoice(response.choices[0], 'category');
  }

  async analyzeRequest(input: AnalysisInput): Promise<unknown> {
    const checklistContext = input.categoryChecklist?.length
      ? `\n\nDomain checklist — mark any of these as missing if not mentioned:\n${input.categoryChecklist.map((i) => `- ${i}`).join('\n')}`
      : '';

    const userContent =
      `Evidence ID: ${input.evidenceRecordId}\n` +
      `Category: ${input.category || 'Unknown'}${checklistContext}\n\n` +
      `Request:\n"${input.originalRequest}"\n\n` +
      `Return one complete JSON object only.`;

    const response = await this.complete(
      [
        { role: 'system', content: ANALYSIS_SYSTEM },
        { role: 'user', content: userContent },
      ],
      true
    );

    const raw = unwrapAnalysis(parseFromChoice(response.choices[0], 'analysis'));
    return normaliseAnalysis(raw, input.evidenceRecordId);
  }

  async interpretRequirement(input: InterpretationInput): Promise<InterpretationResult> {
    const userContent =
      `Ambiguous requirement:\n"${input.requirementText}"\n\n` +
      `Original source wording:\n"${input.originalSourceText}"\n\n` +
      `Project category: ${input.category || 'Unknown'}\n\n` +
      `Propose 2–4 concrete interpretations of what this requirement could specifically mean.`;

    const response = await this.complete(
      [
        { role: 'system', content: INTERPRETATION_SYSTEM },
        { role: 'user', content: userContent },
      ],
      true
    );

    const parsed = parseFromChoice(response.choices[0], 'interpretation') as {
      suggestions?: Array<{
        interpretation: string;
        explanation: string;
        assumptions?: string[];
        confidence?: number;
      }>;
    };

    const rawSuggestions = Array.isArray(parsed?.suggestions) ? parsed.suggestions : [];

    return {
      suggestions: rawSuggestions.map((s) => ({
        interpretation: String(s.interpretation ?? ''),
        explanation: String(s.explanation ?? 'AI-proposed interpretation.'),
        assumptions: Array.isArray(s.assumptions) ? s.assumptions.map(String) : [],
        confidence: typeof s.confidence === 'number'
          ? Math.min(1, Math.max(0, s.confidence > 1 ? s.confidence / 100 : s.confidence))
          : 0.75,
      })),
    };
  }
}
