/**
 * Priority 3: Structured Role Enforcement
 *
 * Defines output schemas per role, parsing logic, and validation.
 * LLMs are instructed to include a <structured> JSON block at the end
 * of their natural language response. This is parsed, validated, and
 * stored in message metadata alongside the clean content.
 */

import { logger } from '../utils/logger.js';

// --- Type definitions ---

export interface ResearcherData {
  claims: Array<{
    claim: string;
    evidence: string;
    confidence: 'high' | 'medium' | 'low';
  }>;
}

export interface CriticData {
  rebuttals: Array<{
    target_agent: string;
    quoted_claim: string;
    counterargument: string;
    severity: 'fatal' | 'major' | 'minor';
  }>;
}

export interface CreativeData {
  alternatives: Array<{
    proposal: string;
    rationale: string;
    builds_on: string | null;
  }>;
}

export interface AnalystData {
  assessment: Array<{
    dimension: string;
    rating: number;
    justification: string;
  }>;
}

export interface SynthesizerData {
  synthesis: {
    agreements: string[];
    disagreements: string[];
    merged_insights: string[];
  };
}

export type StructuredData =
  | ResearcherData
  | CriticData
  | CreativeData
  | AnalystData
  | SynthesizerData;

// --- Prompt instructions per role ---

export const STRUCTURED_INSTRUCTIONS: Record<string, string> = {
  researcher: `

IMPORTANT: After your natural language response, you MUST include a structured analysis section.
Enclose it in <structured> tags containing a JSON object with this exact schema:
<structured>
{"claims": [{"claim": "your claim", "evidence": "supporting evidence", "confidence": "high|medium|low"}]}
</structured>
Include ALL key claims from your response. This data is used for disagreement tracking.`,

  critic: `

IMPORTANT: After your natural language response, you MUST include a structured analysis section.
Enclose it in <structured> tags containing a JSON object with this exact schema:
<structured>
{"rebuttals": [{"target_agent": "agent name", "quoted_claim": "the claim you challenge", "counterargument": "your counter", "severity": "fatal|major|minor"}]}
</structured>
Include ALL rebuttals from your response. Use "fatal" for fundamental flaws, "major" for significant issues, "minor" for small concerns.`,

  creative: `

IMPORTANT: After your natural language response, you MUST include a structured analysis section.
Enclose it in <structured> tags containing a JSON object with this exact schema:
<structured>
{"alternatives": [{"proposal": "your proposal", "rationale": "why this works", "builds_on": "name of idea it extends or null"}]}
</structured>
Include ALL proposals and alternatives from your response.`,

  analyst: `

IMPORTANT: After your natural language response, you MUST include a structured analysis section.
Enclose it in <structured> tags containing a JSON object with this exact schema:
<structured>
{"assessment": [{"dimension": "aspect being evaluated", "rating": 0.85, "justification": "brief justification"}]}
</structured>
Rate each dimension from 0.0 to 1.0. Include ALL dimensions you analyzed.`,

  synthesizer: `

IMPORTANT: After your natural language response, you MUST include a structured analysis section.
Enclose it in <structured> tags containing a JSON object with this exact schema:
<structured>
{"synthesis": {"agreements": ["point 1"], "disagreements": ["point 1"], "merged_insights": ["insight 1"]}}
</structured>
Capture the key agreements, remaining disagreements, and merged insights.`,
};

// --- Parsing ---

export function parseStructuredOutput(
  content: string,
  role: string
): { cleanContent: string; structuredData: StructuredData | null } {
  // Try to extract <structured>...</structured> block
  const regex = /<structured>\s*([\s\S]*?)\s*<\/structured>/i;
  const match = content.match(regex);

  if (!match) {
    return { cleanContent: content, structuredData: null };
  }

  try {
    let jsonStr = match[1].trim();
    // Handle markdown code fences inside the tags
    if (jsonStr.startsWith('```')) {
      jsonStr = jsonStr.replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '');
    }

    const parsed = JSON.parse(jsonStr);

    if (validateStructuredData(parsed, role)) {
      const cleanContent = content.replace(regex, '').trim();
      return { cleanContent, structuredData: parsed };
    }

    logger.warn({ role }, 'Structured data failed validation');
  } catch (err) {
    logger.warn({ role, error: (err as Error).message }, 'Failed to parse structured output');
  }

  // On failure, return full content without structured data
  return { cleanContent: content, structuredData: null };
}

// --- Validation ---

function validateStructuredData(data: any, role: string): boolean {
  if (!data || typeof data !== 'object') return false;

  switch (role) {
    case 'researcher':
      return Array.isArray(data.claims) && data.claims.every((c: any) =>
        typeof c.claim === 'string' && typeof c.evidence === 'string' &&
        ['high', 'medium', 'low'].includes(c.confidence)
      );

    case 'critic':
      return Array.isArray(data.rebuttals) && data.rebuttals.every((r: any) =>
        typeof r.target_agent === 'string' && typeof r.quoted_claim === 'string' &&
        typeof r.counterargument === 'string' &&
        ['fatal', 'major', 'minor'].includes(r.severity)
      );

    case 'creative':
      return Array.isArray(data.alternatives) && data.alternatives.every((a: any) =>
        typeof a.proposal === 'string' && typeof a.rationale === 'string'
      );

    case 'analyst':
      return Array.isArray(data.assessment) && data.assessment.every((a: any) =>
        typeof a.dimension === 'string' && typeof a.rating === 'number' &&
        typeof a.justification === 'string' && a.rating >= 0 && a.rating <= 1
      );

    case 'synthesizer':
      return data.synthesis && typeof data.synthesis === 'object' &&
        Array.isArray(data.synthesis.agreements) &&
        Array.isArray(data.synthesis.disagreements) &&
        Array.isArray(data.synthesis.merged_insights);

    default:
      return false;
  }
}
