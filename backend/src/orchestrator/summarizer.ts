import { pool } from '../db/connection.js';
import { chatCompletion } from '../llm/openrouter.js';
import { logger } from '../utils/logger.js';
import type { MessageWithParticipant } from '../models/message.js';
import { recordTokenUsage, estimateTokens } from './tokens.js';

const SUMMARY_MODEL = 'anthropic/claude-haiku-4.5';

export interface RoundSummary {
  id: string;
  room_id: string;
  round_number: number;
  summary: string;
  key_claims: string[];
  agreements: string[];
  disagreements: string[];
  open_questions: string[];
}

export async function summarizeRound(
  roomId: string,
  roundNumber: number,
  roundMessages: MessageWithParticipant[],
): Promise<RoundSummary> {
  const transcript = roundMessages
    .filter(m => m.role === 'assistant')
    .map(m => `[${m.persona_name || 'Unknown'} (${m.persona_role || 'participant'})]:\n${m.content}`)
    .join('\n\n');

  const prompt = `Summarize this discussion round into a structured format. Be concise but preserve all key information.

Round ${roundNumber} transcript:
${transcript}

Respond in this exact JSON format:
{
  "summary": "2-3 sentence overview of what was discussed and concluded",
  "key_claims": ["claim 1 with attribution", "claim 2 with attribution"],
  "agreements": ["point all participants agree on"],
  "disagreements": ["point of contention with who disagrees"],
  "open_questions": ["unresolved question raised"]
}`;

  const promptTokens = estimateTokens(prompt) + 20;

  try {
    const result = await chatCompletion({
      model: SUMMARY_MODEL,
      messages: [
        { role: 'system', content: 'You are a precise discussion summarizer. Output valid JSON only.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.1,
      maxTokens: 1024,
    });

    const completionTokens = estimateTokens(result.content || '');

    await recordTokenUsage({
      room_id: roomId,
      participant_id: null,
      round_number: roundNumber,
      prompt_tokens: promptTokens,
      completion_tokens: completionTokens,
      model_slug: SUMMARY_MODEL,
    });

    let parsed: any;
    try {
      // Extract JSON from potential markdown code blocks
      const jsonStr = (result.content || '').replace(/```json?\s*/g, '').replace(/```/g, '').trim();
      parsed = JSON.parse(jsonStr);
    } catch {
      logger.warn({ roomId, roundNumber }, 'Failed to parse summary JSON, using raw text');
      parsed = {
        summary: result.content || 'Summary unavailable',
        key_claims: [],
        agreements: [],
        disagreements: [],
        open_questions: [],
      };
    }

    const row = await pool.query(
      `INSERT INTO round_summaries (room_id, round_number, summary, key_claims, agreements, disagreements, open_questions)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (room_id, round_number) DO UPDATE SET
         summary = EXCLUDED.summary, key_claims = EXCLUDED.key_claims,
         agreements = EXCLUDED.agreements, disagreements = EXCLUDED.disagreements,
         open_questions = EXCLUDED.open_questions
       RETURNING *`,
      [
        roomId, roundNumber,
        parsed.summary || '',
        JSON.stringify(parsed.key_claims || []),
        JSON.stringify(parsed.agreements || []),
        JSON.stringify(parsed.disagreements || []),
        JSON.stringify(parsed.open_questions || []),
      ]
    );

    logger.info({ roomId, roundNumber }, 'Round summary created');
    return row.rows[0];
  } catch (error) {
    logger.error(error, 'Failed to summarize round');
    // Return a fallback so the discussion can continue
    const fallback = await pool.query(
      `INSERT INTO round_summaries (room_id, round_number, summary, key_claims, agreements, disagreements, open_questions)
       VALUES ($1, $2, $3, '[]', '[]', '[]', '[]')
       ON CONFLICT (room_id, round_number) DO NOTHING
       RETURNING *`,
      [roomId, roundNumber, `Round ${roundNumber} summary unavailable`]
    );
    return fallback.rows[0] || { id: '', room_id: roomId, round_number: roundNumber, summary: '', key_claims: [], agreements: [], disagreements: [], open_questions: [] };
  }
}

export async function getRoundSummaries(roomId: string): Promise<RoundSummary[]> {
  const res = await pool.query(
    `SELECT * FROM round_summaries WHERE room_id = $1 ORDER BY round_number`,
    [roomId]
  );
  return res.rows;
}

export async function getRoundSummary(roomId: string, roundNumber: number): Promise<RoundSummary | null> {
  const res = await pool.query(
    `SELECT * FROM round_summaries WHERE room_id = $1 AND round_number = $2`,
    [roomId, roundNumber]
  );
  return res.rows[0] || null;
}
