import { pool } from '../db/connection.js';
import type { LLMMessage } from '../llm/types.js';

// Simple token estimation: ~1.3 tokens per word, plus overhead for message framing
export function estimateTokens(text: string): number {
  if (!text) return 0;
  const words = text.split(/\s+/).length;
  return Math.ceil(words * 1.3) + 4; // +4 for message framing tokens
}

export function estimateMessagesTokens(messages: LLMMessage[]): number {
  let total = 0;
  for (const msg of messages) {
    total += estimateTokens(msg.content) + 4; // role + framing
  }
  return total + 2; // conversation framing
}

// Known context windows for common models
const MODEL_CONTEXT_WINDOWS: Record<string, number> = {
  'google/gemini-3.1-flash-lite-preview': 32000,
  'anthropic/claude-haiku-4.5': 200000,
  'openai/gpt-5-nano': 128000,
  'x-ai/grok-4.1-fast': 131072,
  'anthropic/claude-sonnet-4': 200000,
  'meta-llama/llama-4-scout': 512000,
  'deepseek/deepseek-chat-v3-0324': 128000,
  'qwen/qwen3-30b-a3b': 128000,
};

const DEFAULT_CONTEXT_WINDOW = 32000;

export function getContextWindow(modelSlug: string): number {
  return MODEL_CONTEXT_WINDOWS[modelSlug] || DEFAULT_CONTEXT_WINDOW;
}

// Very rough cost estimation per 1M tokens (input/output) in USD
const MODEL_COSTS: Record<string, { input: number; output: number }> = {
  'google/gemini-3.1-flash-lite-preview': { input: 0.075, output: 0.30 },
  'anthropic/claude-haiku-4.5': { input: 0.80, output: 4.00 },
  'openai/gpt-5-nano': { input: 0.10, output: 0.40 },
  'x-ai/grok-4.1-fast': { input: 0.15, output: 0.60 },
  'anthropic/claude-sonnet-4': { input: 3.00, output: 15.00 },
};

const DEFAULT_COST = { input: 0.50, output: 2.00 };

export function estimateCost(modelSlug: string, promptTokens: number, completionTokens: number): number {
  const cost = MODEL_COSTS[modelSlug] || DEFAULT_COST;
  return (promptTokens * cost.input + completionTokens * cost.output) / 1_000_000;
}

// DB operations
export async function recordTokenUsage(data: {
  room_id: string;
  participant_id: string | null;
  round_number: number;
  prompt_tokens: number;
  completion_tokens: number;
  model_slug: string;
}): Promise<void> {
  await pool.query(
    `INSERT INTO token_usage (room_id, participant_id, round_number, prompt_tokens, completion_tokens, model_slug)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [data.room_id, data.participant_id, data.round_number, data.prompt_tokens, data.completion_tokens, data.model_slug]
  );
}

export async function getRoomTokenUsage(roomId: string): Promise<{
  total_prompt_tokens: number;
  total_completion_tokens: number;
  by_participant: { participant_id: string; model_slug: string; prompt_tokens: number; completion_tokens: number }[];
  by_round: { round_number: number; prompt_tokens: number; completion_tokens: number }[];
}> {
  const totalRes = await pool.query(
    `SELECT COALESCE(SUM(prompt_tokens), 0) as prompt, COALESCE(SUM(completion_tokens), 0) as completion
     FROM token_usage WHERE room_id = $1`,
    [roomId]
  );

  const byParticipant = await pool.query(
    `SELECT participant_id, model_slug,
            SUM(prompt_tokens)::int as prompt_tokens, SUM(completion_tokens)::int as completion_tokens
     FROM token_usage WHERE room_id = $1 AND participant_id IS NOT NULL
     GROUP BY participant_id, model_slug`,
    [roomId]
  );

  const byRound = await pool.query(
    `SELECT round_number, SUM(prompt_tokens)::int as prompt_tokens, SUM(completion_tokens)::int as completion_tokens
     FROM token_usage WHERE room_id = $1
     GROUP BY round_number ORDER BY round_number`,
    [roomId]
  );

  return {
    total_prompt_tokens: parseInt(totalRes.rows[0].prompt),
    total_completion_tokens: parseInt(totalRes.rows[0].completion),
    by_participant: byParticipant.rows,
    by_round: byRound.rows,
  };
}

export interface ContextBudgetCheck {
  estimated_prompt_tokens: number;
  context_window: number;
  usage_pct: number;
  warning: boolean;  // >80%
  critical: boolean; // >95%
}

export function checkContextBudget(messages: LLMMessage[], modelSlug: string): ContextBudgetCheck {
  const estimated = estimateMessagesTokens(messages);
  const window = getContextWindow(modelSlug);
  const pct = estimated / window;
  return {
    estimated_prompt_tokens: estimated,
    context_window: window,
    usage_pct: pct,
    warning: pct > 0.8,
    critical: pct > 0.95,
  };
}
