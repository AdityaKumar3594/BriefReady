import Groq from 'groq-sdk';
import { AnalysisProvider, AnalysisInput, CategoryInput } from './types.js';

const CATEGORY_SUGGESTION_PROMPT = `You are a requirements analyst. Analyze the project request and suggest the most appropriate project category.

Respond with valid JSON only, matching this exact structure:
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
4. For "missing": leave evidenceTraces empty — do NOT invent quotes
5. For "conflict": include evidence from both conflicting statements
6. The evidenceQuote must exactly match the source text slice at [startOffset, endOffset]

Respond with valid JSON only, matching this exact structure:
{
  "requirements": [
    {
      "text": "atomic requirement statement",
      "status": "confirmed|unclear|conflict|missing",
      "evidenceTraces": [
        {
          "sourceRecordId": "<provided evidence record ID>",
          "evidenceQuote": "<exact substring from source>",
          "startOffset": <integer>,
          "endOffset": <integer>
        }
      ],
      "classificationReason": "explanation",
      "requirementType": "functional|non-functional|constraint|deadline|deliverable",
      "aiConfidenceEstimate": 0.0,
      "needsReview": false
    }
  ],
  "conflictGroups": [
    {
      "memberRequirementIndices": [0, 1],
      "explanation": "these statements contradict each other"
    }
  ],
  "clarificationQuestions": [
    {
      "questionText": "client-ready question",
      "linkedRequirementIndices": [0],
      "priority": "blocker|important|optional",
      "priorityReason": "why this priority"
    }
  ]
}`;

export class GroqProvider implements AnalysisProvider {
  public readonly id = 'groq';
  public readonly modelId: string;
  private readonly client: Groq;

  constructor() {
    if (!process.env.GROQ_API_KEY) {
      throw new Error('GROQ_API_KEY environment variable is required');
    }
    this.client = new Groq({ apiKey: process.env.GROQ_API_KEY });
    this.modelId = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
  }

  async suggestCategory(input: CategoryInput): Promise<unknown> {
    const response = await this.client.chat.completions.create({
      model: this.modelId,
      messages: [
        { role: 'system', content: CATEGORY_SUGGESTION_PROMPT },
        { role: 'user', content: `Project request:\n\n${input.requestText}` },
      ],
      temperature: 0.1,
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('Empty response from Groq category suggestion');
    return JSON.parse(content);
  }

  async analyzeRequest(input: AnalysisInput): Promise<unknown> {
    const checklistContext = input.categoryChecklist?.length
      ? `\n\nDomain checklist to check for missing items:\n${input.categoryChecklist.map((item) => `- ${item}`).join('\n')}`
      : '';

    const userMessage = `Evidence Record ID: ${input.evidenceRecordId}
Project Category: ${input.category || 'Unknown'}${checklistContext}

Original client request (analyze this text exactly):
"""
${input.originalRequest}
"""

Extract all atomic requirements from this request. All character offsets must reference positions in the ORIGINAL CLIENT REQUEST text above.`;

    const response = await this.client.chat.completions.create({
      model: this.modelId,
      messages: [
        { role: 'system', content: ANALYSIS_PROMPT },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.1,
      response_format: { type: 'json_object' },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('Empty response from Groq analysis');
    return JSON.parse(content);
  }
}
