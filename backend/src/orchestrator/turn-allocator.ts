/**
 * Priority 4: Dynamic Turn Allocation
 *
 * Replaces fixed sequential order with context-aware orchestration.
 * After each agent speaks, a cheap model call determines who should
 * speak next based on the message content and available participants.
 * Falls back to round-robin if uncertain.
 */

import { chatCompletion } from '../llm/openrouter.js';
import { logger } from '../utils/logger.js';
import type { ParticipantWithModel } from '../models/participant.js';
import type { LLMMessage } from '../llm/types.js';

const ALLOCATOR_MODEL = 'anthropic/claude-haiku-4-5';

interface TurnDecision {
  nextSpeakerId: string;
  reasoning: string;
}

/**
 * Select the next speaker based on the last message content.
 * For the first turn of a round, picks the first available participant.
 */
export async function selectNextSpeaker(
  lastMessage: { content: string; role: string; name: string } | null,
  availableParticipants: ParticipantWithModel[],
  round: number,
): Promise<TurnDecision> {
  if (availableParticipants.length === 0) {
    throw new Error('No available participants');
  }

  // First turn of round or only one participant left → no need for LLM
  if (!lastMessage || availableParticipants.length === 1) {
    return {
      nextSpeakerId: availableParticipants[0].id,
      reasoning: !lastMessage ? 'First speaker of the round' : 'Only participant remaining',
    };
  }

  try {
    const decision = await callAllocator(lastMessage, availableParticipants, round);
    if (decision) return decision;
  } catch (err) {
    logger.warn({ error: (err as Error).message }, 'Turn allocator LLM call failed, falling back to round-robin');
  }

  // Fallback: round-robin (first available by sort_order)
  return {
    nextSpeakerId: availableParticipants[0].id,
    reasoning: 'Round-robin fallback',
  };
}

async function callAllocator(
  lastMessage: { content: string; role: string; name: string },
  participants: ParticipantWithModel[],
  round: number,
): Promise<TurnDecision | null> {
  const contentPreview = lastMessage.content.slice(0, 600);

  const participantList = participants
    .map(p => `- ID: ${p.id} | Name: ${p.persona_name} | Role: ${p.persona_role}`)
    .join('\n');

  const messages: LLMMessage[] = [
    {
      role: 'system',
      content: `You are a discussion orchestrator. Given the last message and available participants, decide who should speak next.

Rules:
- If a factual claim was just made → prefer Critic or Analyst next
- If a weakness or flaw was identified → prefer Researcher or Creative next
- If a new proposal or idea was introduced → prefer Critic next
- If analysis or data was presented → prefer Creative or Synthesizer next
- If the speaker was a human moderator giving direction → pick the most relevant role for their request
- Consider who would create the most productive next exchange
- If uncertain, pick the first available participant

Respond with ONLY a JSON object: {"next_speaker_id": "the participant ID", "reasoning": "brief reason"}`,
    },
    {
      role: 'user',
      content: `Round: ${round}
Last speaker: ${lastMessage.name} (${lastMessage.role})
Last message preview:
${contentPreview}

Available participants:
${participantList}`,
    },
  ];

  const result = await chatCompletion({
    model: ALLOCATOR_MODEL,
    messages,
    maxTokens: 150,
    temperature: 0.1,
  });

  if (!result.content) return null;

  try {
    // Extract JSON from response (handle markdown fencing)
    let jsonStr = result.content.trim();
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) jsonStr = jsonMatch[0];

    const parsed = JSON.parse(jsonStr);
    const validId = participants.find(p => p.id === parsed.next_speaker_id);

    if (validId) {
      logger.debug({
        nextSpeaker: validId.persona_name,
        reasoning: parsed.reasoning,
      }, 'Turn allocator decision');

      return {
        nextSpeakerId: parsed.next_speaker_id,
        reasoning: parsed.reasoning || 'Allocator decision',
      };
    }

    // Try matching by name if ID didn't match
    const byName = participants.find(
      p => p.persona_name.toLowerCase() === (parsed.next_speaker_id || '').toLowerCase()
    );
    if (byName) {
      return {
        nextSpeakerId: byName.id,
        reasoning: parsed.reasoning || 'Allocator decision (name match)',
      };
    }
  } catch {
    logger.debug('Failed to parse allocator response');
  }

  return null;
}
