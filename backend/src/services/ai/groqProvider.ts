import Groq from 'groq-sdk';
import { AnalysisProvider, AnalysisInput, CategoryInput } from './types.js';

// ─── Prompts ────────────────────────────────────────────────────────────────

const CATEGORY_SYSTEM = `You are a requirements analyst. Your only job is to output a single JSON object — no markdown, no code fences, no prose before or after the JSON.

Output this exact shape:
{"suggestedCategory":"<name>","confidence":<0.0-1.0>,"rationale":"<one sentence>"}

Available categories: "E-commerce", "Portfolio website", "SaaS", "Mobile app", "API", "Corporate website", "Marketplace", "Dashboard/Analytics tool", "Internal tool", "Other"`;

const ANALYSIS_SYSTEM = `You are a requirements analyst. Your only job is to output a single JSON object — no markdown, no code fences, no prose before or after the JSON.

Rules:
- Split compound statements into individual atomic requirements.
- status must be exactly one of: confirmed | unclear | conflict | missing
- confirmed and unclear MUST have evidenceTraces with an exact substring quote and correct zero-based end-exclusive character offsets into the original request.
- missing MUST have evidenceTraces as an empty array []. Do NOT invent quotes.
- conflict items MUST have traces for each conflicting side.

Output this exact shape:
{
  "requirements": [
    {
      "text": "one atomic requirement",
      "status": "confirmed",
      "evidenceTraces": [{"sourceRecordId":"<id>","evidenceQuote":"<exact text>","startOffset":0,"endOffset":5}],
      "classificationReason": "why",
      "requirementType": "functional",
      "aiConfidenceEstimate": 0.9,
      "needsReview": false
    }
  ],
  "conflictGroups": [],
  "clarificationQuestions": [
    {"questionText":"?","linkedRequirementIndices":[0],"priority":"blocker","priorityReason":"why"}
  ]
}`;

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Pull the first valid JSON object out of a model response string. */
function extractJson(raw: string): unknown {
  // Strip markdown code fences
  let s = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();

  // Some reasoning models wrap the answer in <answer>…</answer>
  const answerMatch = s.match(/<answer>([\s\S]*?)<\/answer>/i);
  if (answerMatch) s = answerMatch[1].trim();

  try {
    return JSON.parse(s);
  } catch {
    // Find outermost { … }
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(s.slice(start, end + 1));
      } catch {
        // fall through
      }
    }
    throw new Error(
      `Model did not return valid JSON. First 300 chars: ${raw.slice(0, 300)}`
    );
  }
}

/**
 * Extract message content from a Groq completion choice.
 * Reasoning models (gpt-oss-120b) sometimes put the final answer in
 * message.content and reasoning in message.reasoning, but can also emit
 * empty content when the reasoning budget is exhausted.  Fall back to
 * the reasoning field so we can still parse whatever the model produced.
 */
function extractContent(choice: Groq.Chat.Completions.ChatCompletion.Choice): string {
  const content = choice.message?.content?.trim() ?? '';
  if (content) return content;

  // Reasoning model fallback
  const reasoning = (choice.message as unknown as { reasoning?: string }).reasoning?.trim() ?? '';
  if (reasoning) {
    // The reasoning field may contain the JSON we need
    return reasoning;
  }

  return '';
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
    this.modelId = process.env.GROQ_MODEL || 'openai/gpt-oss-20b';
  }

  async suggestCategory(input: CategoryInput): Promise<unknown> {
    const response = await this.client.chat.completions.create({
      model: this.modelId,
      messages: [
        { role: 'system', content: CATEGORY_SYSTEM },
        { role: 'user', content: `Project request:\n\n${input.requestText}` },
      ],
      temperature: 0.1,
    });

    const content = extractContent(response.choices[0]);
    if (!content) {
      throw new Error(
        `Empty response from Groq (category). finish_reason=${response.choices[0]?.finish_reason}`
      );
    }
    return extractJson(content);
  }

  async analyzeRequest(input: AnalysisInput): Promise<unknown> {
    const checklistContext = input.categoryChecklist?.length
      ? `\n\nDomain checklist — mark any of these as missing if not mentioned:\n${input.categoryChecklist.map((i) => `- ${i}`).join('\n')}`
      : '';

    const userContent =
      `Evidence Record ID: ${input.evidenceRecordId}\n` +
      `Project Category: ${input.category || 'Unknown'}${checklistContext}\n\n` +
      `Original client request:\n"""\n${input.originalRequest}\n"""\n\n` +
      `All startOffset/endOffset values must be character positions in the original client request above.`;

    const response = await this.client.chat.completions.create({
      model: this.modelId,
      messages: [
        { role: 'system', content: ANALYSIS_SYSTEM },
        { role: 'user', content: userContent },
      ],
      temperature: 0.1,
    });

    const content = extractContent(response.choices[0]);
    if (!content) {
      throw new Error(
        `Empty response from Groq (analysis). finish_reason=${response.choices[0]?.finish_reason}`
      );
    }
    return extractJson(content);
  }
}
