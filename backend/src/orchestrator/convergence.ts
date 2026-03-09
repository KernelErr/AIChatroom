import { pool } from '../db/connection.js';
import { chatCompletion } from '../llm/openrouter.js';
import { logger } from '../utils/logger.js';
import { recordTokenUsage, estimateTokens } from './tokens.js';
import type { RoundSummary } from './summarizer.js';

const CONVERGENCE_MODEL = 'anthropic/claude-haiku-4.5';

export interface ConvergenceCheck {
  has_new_disagreement: boolean;
  confidence: number;
  reasoning: string;
}

export async function checkConvergence(
  roomId: string,
  roundNumber: number,
  currentSummary: RoundSummary,
  previousSummary: RoundSummary | null,
): Promise<ConvergenceCheck> {
  if (!previousSummary) {
    // First round — always has new substance
    const result: ConvergenceCheck = { has_new_disagreement: true, confidence: 1.0, reasoning: 'First round of discussion' };
    await saveConvergenceCheck(roomId, roundNumber, result);
    return result;
  }

  const prompt = `Compare these two consecutive rounds of a group discussion and determine if the discussion has converged (no meaningful new disagreements or substantive new ideas).

PREVIOUS ROUND (Round ${previousSummary.round_number}):
Summary: ${previousSummary.summary}
Key claims: ${JSON.stringify(previousSummary.key_claims)}
Agreements: ${JSON.stringify(previousSummary.agreements)}
Disagreements: ${JSON.stringify(previousSummary.disagreements)}
Open questions: ${JSON.stringify(previousSummary.open_questions)}

CURRENT ROUND (Round ${currentSummary.round_number}):
Summary: ${currentSummary.summary}
Key claims: ${JSON.stringify(currentSummary.key_claims)}
Agreements: ${JSON.stringify(currentSummary.agreements)}
Disagreements: ${JSON.stringify(currentSummary.disagreements)}
Open questions: ${JSON.stringify(currentSummary.open_questions)}

Respond in this exact JSON format:
{
  "has_new_substantive_disagreement": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation"
}

Return false ONLY if participants are essentially repeating/rephrasing the same points with no meaningful new information, disagreements, or perspectives.`;

  const promptTokens = estimateTokens(prompt) + 20;

  try {
    const response = await chatCompletion({
      model: CONVERGENCE_MODEL,
      messages: [
        { role: 'system', content: 'You analyze discussion convergence. Output valid JSON only.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.1,
      maxTokens: 256,
    });

    const completionTokens = estimateTokens(response.content || '');

    await recordTokenUsage({
      room_id: roomId,
      participant_id: null,
      round_number: roundNumber,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      model_slug: CONVERGENCE_MODEL,
    });

    let parsed: any;
    try {
      const jsonStr = (response.content || '').replace(/```json?\s*/g, '').replace(/```/g, '').trim();
      parsed = JSON.parse(jsonStr);
    } catch {
      logger.warn({ roomId, roundNumber }, 'Failed to parse convergence JSON');
      parsed = { has_new_substantive_disagreement: true, confidence: 0.5, reasoning: 'Parse error, assuming not converged' };
    }

    const result: ConvergenceCheck = {
      has_new_disagreement: parsed.has_new_substantive_disagreement !== false,
      confidence: Math.max(0, Math.min(1, parsed.confidence ?? 0.5)),
      reasoning: parsed.reasoning || '',
    };

    await saveConvergenceCheck(roomId, roundNumber, result);
    logger.info({ roomId, roundNumber, converged: !result.has_new_disagreement, confidence: result.confidence }, 'Convergence check');
    return result;
  } catch (error) {
    logger.error(error, 'Convergence check failed');
    const fallback: ConvergenceCheck = { has_new_disagreement: true, confidence: 0, reasoning: 'Check failed, continuing' };
    await saveConvergenceCheck(roomId, roundNumber, fallback);
    return fallback;
  }
}

async function saveConvergenceCheck(roomId: string, roundNumber: number, check: ConvergenceCheck): Promise<void> {
  await pool.query(
    `INSERT INTO convergence_checks (room_id, round_number, has_new_disagreement, confidence, reasoning)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (room_id, round_number) DO UPDATE SET
       has_new_disagreement = EXCLUDED.has_new_disagreement,
       confidence = EXCLUDED.confidence, reasoning = EXCLUDED.reasoning`,
    [roomId, roundNumber, check.has_new_disagreement, check.confidence, check.reasoning]
  );
}

export async function getConvergenceHistory(roomId: string): Promise<{
  round_number: number;
  has_new_disagreement: boolean;
  confidence: number;
  reasoning: string;
}[]> {
  const res = await pool.query(
    `SELECT round_number, has_new_disagreement, confidence, reasoning
     FROM convergence_checks WHERE room_id = $1 ORDER BY round_number`,
    [roomId]
  );
  return res.rows;
}

/**
 * Returns true if the discussion should stop early (2 consecutive rounds with no new disagreement, confidence > 0.8)
 */
export async function shouldStopEarly(roomId: string): Promise<boolean> {
  const res = await pool.query(
    `SELECT has_new_disagreement, confidence FROM convergence_checks
     WHERE room_id = $1 ORDER BY round_number DESC LIMIT 2`,
    [roomId]
  );

  if (res.rows.length < 2) return false;

  return res.rows.every(
    (row: any) => !row.has_new_disagreement && row.confidence > 0.8
  );
}
