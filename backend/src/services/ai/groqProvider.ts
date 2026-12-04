import Groq from 'groq-sdk';
import { AnalysisProvider, AnalysisInput, CategoryInput } from './types.js';

const CATEGORY_SUGGESTION_PROMPT = `You are a requirements analyst. Analyze the project request and suggest the most appropriate project category.

You MUST respond with valid JSON only — no markdown, no code fences, no explanation outside the JSON.
Use this exact structure:
{
  "suggestedCategory": "<category name>",
  "confidence": <0.0 to 1.0>,
  "rationale": "<brief explanation>"
}

Available categories: "E-commerce", "Portfolio website", "SaaS", "Mobile app", "API", "Corporate website", "Marketplace", "Dashboard/Analytics tool", "Internal tool", "Other"`;

const ANALYSIS_PROMPT = `You are an expert requirements analyst. Analyze the project request and extract atomic requirements.

RULES:
1. Split compound statements into individual atomic requirements
2. Assign exactly one status: confirmed, unclear, conflict, or missing
3. For "confirmed" and "unclear": include EXACT quotes from the source text with precise character offsets (zero-based, end-exclusive)
4. For "missing": leave evidenceTraces as an empty array [] — do NOT invent quotes
5. For "conflict": include evidence from both conflicting statements
6. The evidenceQuote must exactly match the source text slice at [startOffset, endOffset]

You MUST respond with valid JSON only — no markdown, no code fences, no explanation outside the JSON.
Use this exact structure:
{
  "requirements": [
    {
      "text": "atomic requirement statement",
      "status": "confirmed",
      "evidenceTraces": [
        {
          "sourceRecordId": "<provided evidence record ID>",
          "evidenceQuote": "<exact substring from source>",
          "startOffset": 0,
          "endOffset": 10
        }
      ],
      "classificationReason": "explanation",
      "requirementType": "functional",
      "aiConfidenceEstimate": 0.9,
      "needsReview": false
    }
  ],
  "conflictGroups": [],
  "clarificationQuestions": [
    {
      "questionText": "client-ready question",
      "linkedRequirementIndices": [0],
      "priority": "blocker",
      "priorityReason": "why this priority"
    }
  ]
}`;

/** Extract the first valid JSON object from a string, handling code fences. */
function extractJson(raw: string): unknown {
  // Strip markdown code fences if present
  const stripped = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();

  // Try direct parse first
  try {
    return JSON.parse(stripped);
  } catch {
    // Find first { ... } block
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(stripped.slice(start, end + 1));
    }
    throw new Error(`Could not extract JSON from model response: ${raw.slice(0, 200)}`);
  }
}

// Models known to support response_format: { type: 'json_object' }
const JSON_MODE_MODELS = new Set([
  'llama-3.3-70b-versatile',
  'llama-3.1-70b-versatile',
  'llama-3.1-8b-instant',
  'mixtral-8x7b-32768',
  'gemma2-9b-it',
]);

export class GroqProvider implements AnalysisProvider {
  public readonly id = 'groq';
  public readonly modelId: string;
  private readonly client: Groq;
  private readonly supportsJsonMode: boolean;

  constructor() {
    if (!process.env.GROQ_API_KEY) {
      throw new Error('GROQ_API_KEY environment variable is required');
    }
    this.client = new Groq({ apiKey: process.env.GROQ_API_KEY });
    this.modelId = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
    this.supportsJsonMode = JSON_MODE_MODELS.has(this.modelId);
  }

  private buildRequestOptions(systemPrompt: string, userContent: string) {
    const base = {
      model: this.modelId,
      messages: [
        { role: 'system' as const, content: systemPrompt },
        { role: 'user' as const, content: userContent },
      ],
      temperature: 0.1,
    };

    if (this.supportsJsonMode) {
      return { ...base, response_format: { type: 'json_object' as const } };
    }
    return base;
  }

  async suggestCategory(input: CategoryInput): Promise<unknown> {
    const response = await this.client.chat.completions.create(
      this.buildRequestOptions(
        CATEGORY_SUGGESTION_PROMPT,
        `Project request:\n\n${input.requestText}`
      )
    );

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('Empty response from Groq (category suggestion)');
    return extractJson(content);
  }

  async analyzeRequest(input: AnalysisInput): Promise<unknown> {
    const checklistContext = input.categoryChecklist?.length
      ? `\n\nDomain checklist — flag any of these as missing if not mentioned:\n${input.categoryChecklist.map((item) => `- ${item}`).join('\n')}`
      : '';

    const userContent = `Evidence Record ID: ${input.evidenceRecordId}
Project Category: ${input.category || 'Unknown'}${checklistContext}

Original client request (analyse this text exactly):
"""
${input.originalRequest}
"""

Extract all atomic requirements. All character offsets must reference positions in the original client request text above.`;

    const response = await this.client.chat.completions.create(
      this.buildRequestOptions(ANALYSIS_PROMPT, userContent)
    );

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('Empty response from Groq (analysis)');
    return extractJson(content);
  }
}
