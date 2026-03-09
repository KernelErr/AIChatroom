import { Server } from 'socket.io';
import { getTask, updateTask, type Task } from '../models/task.js';
import { getRoomByTaskId } from '../models/room.js';
import { getParticipantsByRoom, type ParticipantWithModel } from '../models/participant.js';
import { getMessagesByRoom, createMessage, updateMessage, createToolExecution, updateToolExecution } from '../models/message.js';
import { chatCompletionStream } from '../llm/openrouter.js';
import { toolDefinitions, executeTool } from '../tools/registry.js';
import { buildSystemPrompt, buildRoundPrompt } from './prompts.js';
import { getModeConfig } from './modes.js';
import { runSynthesis } from './moderator.js';
import { estimateMessagesTokens, estimateTokens, estimateCost, recordTokenUsage, checkContextBudget } from './tokens.js';
import { summarizeRound, getRoundSummaries, type RoundSummary } from './summarizer.js';
import { checkConvergence, shouldStopEarly } from './convergence.js';
import { parseStructuredOutput } from './schemas.js';
import { selectNextSpeaker } from './turn-allocator.js';
import { drainHumanMessages, clearHumanQueue } from '../ws/handler.js';
import { logger } from '../utils/logger.js';
import type { LLMMessage, LLMToolCall } from '../llm/types.js';

// Track running engines so we can abort them
const runningEngines = new Map<string, AbortController>();

export function isEngineRunning(taskId: string): boolean {
  return runningEngines.has(taskId);
}

export function abortEngine(taskId: string): boolean {
  const controller = runningEngines.get(taskId);
  if (controller) {
    controller.abort();
    runningEngines.delete(taskId);
    return true;
  }
  return false;
}

export async function startDiscussion(taskId: string, io: Server): Promise<void> {
  const abortController = new AbortController();
  runningEngines.set(taskId, abortController);

  try {
    await runDiscussion(taskId, io, abortController.signal);
  } catch (error: any) {
    if (error.name === 'AbortError' || abortController.signal.aborted) {
      logger.info({ taskId }, 'Discussion aborted');
      await updateTask(taskId, { status: 'failed' });
      const room = await getRoomByTaskId(taskId);
      if (room) {
        io.to(room.id).emit('task:status', { taskId, status: 'failed' });
      }
    } else {
      logger.error(error, 'Discussion engine error');
      await updateTask(taskId, { status: 'failed' });
      const room = await getRoomByTaskId(taskId);
      if (room) {
        io.to(room.id).emit('task:status', { taskId, status: 'failed' });
        io.to(room.id).emit('error', { message: error.message, code: 'ENGINE_ERROR' });
      }
    }
  } finally {
    runningEngines.delete(taskId);
    // Clean up human message queue to prevent memory leak
    const room = await getRoomByTaskId(taskId).catch(() => null);
    if (room) clearHumanQueue(room.id);
  }
}

async function runDiscussion(taskId: string, io: Server, signal: AbortSignal): Promise<void> {
  const task = await getTask(taskId);
  if (!task) throw new Error(`Task ${taskId} not found`);

  const room = await getRoomByTaskId(taskId);
  if (!room) throw new Error(`Room for task ${taskId} not found`);

  const participants = await getParticipantsByRoom(room.id);
  if (participants.length === 0) throw new Error('No participants in room');

  const modeConfig = getModeConfig(task.mode);

  // Update status
  await updateTask(taskId, { status: 'discussing' });
  io.to(room.id).emit('task:status', { taskId, status: 'discussing' });

  logger.info({ taskId, roomId: room.id, participants: participants.length, rounds: task.max_rounds }, 'Starting discussion');

  let totalPromptTokens = task.total_prompt_tokens ?? 0;
  let totalCompletionTokens = task.total_completion_tokens ?? 0;

  // Discussion rounds
  for (let round = task.current_round + 1; round <= task.max_rounds; round++) {
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

    // Update current_round in DB immediately so page refresh shows correct progress
    await updateTask(taskId, { current_round: round });

    io.to(room.id).emit('round:start', {
      roomId: room.id,
      roundNumber: round,
      totalRounds: task.max_rounds,
    });

    logger.info({ taskId, round }, 'Starting round');

    // Load prior round summaries for context compression
    const priorSummaries = await getRoundSummaries(room.id);

    // --- Priority 4: Dynamic Turn Allocation ---
    // Instead of iterating participants sequentially, use context-aware allocation
    const spokenThisRound = new Set<string>();
    let lastTurnInfo: { content: string; role: string; name: string } | null = null;

    while (spokenThisRound.size < participants.length) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

      // --- Priority 5: Check for human interventions between turns ---
      await processHumanInterventions(room.id, round, io);

      // Select next speaker dynamically
      const remaining = participants
        .filter(p => !spokenThisRound.has(p.id))
        .sort((a, b) => a.sort_order - b.sort_order);

      const decision = await selectNextSpeaker(lastTurnInfo, remaining, round);
      const participant = remaining.find(p => p.id === decision.nextSpeakerId) || remaining[0];

      logger.debug({
        participant: participant.persona_name,
        reasoning: decision.reasoning,
        round,
      }, 'Turn allocated');

      io.to(room.id).emit('participant:thinking', {
        roomId: room.id,
        participantId: participant.id,
      });

      const result = await processParticipantTurn(participant, room.id, task, round, modeConfig, priorSummaries, io, signal);
      totalPromptTokens += result.promptTokens;
      totalCompletionTokens += result.completionTokens;
      spokenThisRound.add(participant.id);

      // Track last message for turn allocation
      if (result.lastContent) {
        lastTurnInfo = {
          content: result.lastContent,
          role: participant.persona_role,
          name: participant.persona_name,
        };
      }
    }

    // Final human intervention check at end of round
    await processHumanInterventions(room.id, round, io);

    // Checkpoint round + update token totals
    const cost = estimateCost('aggregate', totalPromptTokens, totalCompletionTokens);
    await updateTask(taskId, {
      current_round: round,
      total_prompt_tokens: totalPromptTokens,
      total_completion_tokens: totalCompletionTokens,
      estimated_cost_usd: cost,
    });

    io.to(room.id).emit('round:end', { roomId: room.id, roundNumber: round });

    // Emit live token stats
    io.to(room.id).emit('task:tokens', {
      taskId,
      totalPromptTokens,
      totalCompletionTokens,
      estimatedCostUsd: cost,
    });

    logger.info({ taskId, round, totalPromptTokens, totalCompletionTokens }, 'Round completed');

    // Summarize this round
    const roundMessages = await getMessagesByRoom(room.id, round);
    const currentSummary = await summarizeRound(room.id, round, roundMessages);

    // Convergence detection (skip for round 1 and last round)
    if (round > 1 && round < task.max_rounds) {
      const prevSummary = priorSummaries.length > 0 ? priorSummaries[priorSummaries.length - 1] : null;
      const convergenceResult = await checkConvergence(room.id, round, currentSummary, prevSummary);

      // Compute convergence score: 0 = fully divergent, 1 = fully converged
      const convergenceScore = convergenceResult.has_new_disagreement
        ? Math.max(0, 1 - convergenceResult.confidence)
        : convergenceResult.confidence;

      await updateTask(taskId, { convergence_score: convergenceScore });

      io.to(room.id).emit('task:convergence', {
        taskId,
        roundNumber: round,
        convergenceScore,
        hasNewDisagreement: convergenceResult.has_new_disagreement,
        reasoning: convergenceResult.reasoning,
      });

      // Check for early stop (2 consecutive converged rounds)
      if (await shouldStopEarly(room.id)) {
        logger.info({ taskId, round }, 'Discussion converged — triggering early synthesis');
        io.to(room.id).emit('task:converged', {
          taskId,
          roundNumber: round,
          message: 'Discussion has converged, synthesizing results.',
        });
        break;
      }
    }
  }

  // Synthesis
  await runSynthesis(room.id, { ...task, status: 'synthesizing' }, io);
}

// --- Priority 5: Process queued human messages ---

async function processHumanInterventions(roomId: string, round: number, io: Server): Promise<void> {
  const humanMessages = drainHumanMessages(roomId);
  // Messages are already saved to DB and broadcast by the socket handler.
  // The engine just needs to acknowledge them so they appear in conversation history
  // for subsequent LLM calls. They are already in the DB via ws/handler.ts.
  if (humanMessages.length > 0) {
    logger.info({ roomId, count: humanMessages.length }, 'Human interventions processed');
  }
}

// --- Turn processing ---

interface TurnResult {
  promptTokens: number;
  completionTokens: number;
  lastContent: string;
}

async function processParticipantTurn(
  participant: ParticipantWithModel,
  roomId: string,
  task: Task,
  round: number,
  modeConfig: ReturnType<typeof getModeConfig>,
  priorSummaries: RoundSummary[],
  io: Server,
  signal: AbortSignal,
  depth: number = 0
): Promise<TurnResult> {
  const MAX_TOOL_DEPTH = 3;
  if (depth > MAX_TOOL_DEPTH) {
    logger.warn({ participantId: participant.id }, 'Max tool call depth reached');
    return { promptTokens: 0, completionTokens: 0, lastContent: '' };
  }

  // Build messages for the LLM
  const systemPrompt = buildSystemPrompt(participant, task, round);
  const roundPrompt = buildRoundPrompt(task.mode, round, task.max_rounds);
  const conversationHistory = await getMessagesByRoom(roomId);

  const messages: LLMMessage[] = [
    { role: 'system', content: systemPrompt },
  ];

  // Determine if we should use rolling summarization
  const useRollingSummaries = priorSummaries.length > 0 && round > 2;

  if (useRollingSummaries) {
    // Add summaries for older rounds
    const summaryText = priorSummaries
      .filter(s => s.round_number < round - 1)
      .map(s => {
        const parts = [`## Round ${s.round_number} Summary\n${s.summary}`];
        if (s.key_claims && (s.key_claims as any).length > 0) parts.push(`Key claims: ${JSON.stringify(s.key_claims)}`);
        if (s.disagreements && (s.disagreements as any).length > 0) parts.push(`Disagreements: ${JSON.stringify(s.disagreements)}`);
        if (s.open_questions && (s.open_questions as any).length > 0) parts.push(`Open questions: ${JSON.stringify(s.open_questions)}`);
        return parts.join('\n');
      })
      .join('\n\n');

    if (summaryText) {
      messages.push({
        role: 'user',
        content: `[Discussion History — Summarized]\n\n${summaryText}`,
      });
    }

    // Add full messages only from the previous round and current round
    for (const msg of conversationHistory) {
      if (msg.role === 'system' || msg.is_streaming) continue;
      if (msg.round_number < round - 1) continue; // Skip — covered by summaries

      if (msg.role === 'assistant') {
        if (msg.participant_id === participant.id) {
          messages.push({ role: 'assistant', content: msg.content });
        } else {
          const label = `[${msg.persona_name || 'Participant'} (${msg.persona_role || 'member'}) - Round ${msg.round_number}]`;
          messages.push({ role: 'user', content: `${label}:\n${msg.content}` });
        }
      } else if (msg.role === 'tool_result' && msg.participant_id === participant.id) {
        messages.push({ role: 'user', content: `[Tool Result]: ${msg.content}` });
      } else if (msg.role === 'human') {
        // Priority 5: Include human moderator messages in context
        messages.push({ role: 'user', content: `[Human Moderator - Round ${msg.round_number}]:\n${msg.content}` });
      }
    }
  } else {
    // Full history pass-through (rounds 1-2)
    for (const msg of conversationHistory) {
      if (msg.role === 'system') continue;
      if (msg.is_streaming) continue;

      if (msg.role === 'assistant') {
        if (msg.participant_id === participant.id) {
          messages.push({ role: 'assistant', content: msg.content });
        } else {
          const label = `[${msg.persona_name || 'Participant'} (${msg.persona_role || 'member'}) - Round ${msg.round_number}]`;
          messages.push({ role: 'user', content: `${label}:\n${msg.content}` });
        }
      } else if (msg.role === 'tool_result' && msg.participant_id === participant.id) {
        messages.push({ role: 'user', content: `[Tool Result]: ${msg.content}` });
      } else if (msg.role === 'human') {
        // Priority 5: Include human moderator messages in context
        messages.push({ role: 'user', content: `[Human Moderator - Round ${msg.round_number}]:\n${msg.content}` });
      }
    }
  }

  // Add the round prompt
  messages.push({ role: 'user', content: roundPrompt });

  // Context budget check
  const budget = checkContextBudget(messages, participant.model_slug);
  if (budget.critical) {
    logger.warn({
      participantId: participant.id, model: participant.model_slug,
      estimatedTokens: budget.estimated_prompt_tokens, contextWindow: budget.context_window,
      usagePct: Math.round(budget.usage_pct * 100),
    }, 'Context budget CRITICAL — skipping participant turn');

    io.to(roomId).emit('context:warning', {
      roomId, participantId: participant.id,
      model: participant.model_slug,
      usagePct: Math.round(budget.usage_pct * 100),
      level: 'critical',
    });

    return { promptTokens: 0, completionTokens: 0, lastContent: '' };
  }

  if (budget.warning) {
    logger.warn({
      participantId: participant.id, model: participant.model_slug,
      usagePct: Math.round(budget.usage_pct * 100),
    }, 'Context budget warning');

    io.to(roomId).emit('context:warning', {
      roomId, participantId: participant.id,
      model: participant.model_slug,
      usagePct: Math.round(budget.usage_pct * 100),
      level: 'warning',
    });
  }

  const promptTokens = budget.estimated_prompt_tokens;

  // Create placeholder message
  const message = await createMessage({
    room_id: roomId,
    participant_id: participant.id,
    round_number: round,
    role: 'assistant',
    content: '',
    is_streaming: true,
  });

  // Determine if this model supports tools
  // On last allowed depth, strip tools to force the model to produce text
  const tools = (participant.supports_tools && depth < MAX_TOOL_DEPTH) ? toolDefinitions : undefined;

  let fullContent = '';
  let toolCalls: LLMToolCall[] = [];

  await new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    chatCompletionStream(
      {
        model: participant.model_slug,
        messages,
        tools,
        maxTokens: participant.max_tokens,
        temperature: modeConfig.participantTemperature,
      },
      {
        onToken: (token) => {
          fullContent += token;
          io.to(roomId).emit('message:stream', {
            messageId: message.id,
            participantId: participant.id,
            delta: token,
            done: false,
          });
        },
        onToolCall: (tc) => {
          toolCalls.push(tc);
        },
        onDone: async (content, tcs) => {
          fullContent = content || fullContent;
          toolCalls = tcs.length > 0 ? tcs : toolCalls;

          // --- Priority 3: Parse structured output ---
          const parsed = parseStructuredOutput(fullContent, participant.persona_role);

          const metadata: Record<string, any> = {};
          if (toolCalls.length > 0) metadata.tool_calls = toolCalls;
          if (parsed.structuredData) {
            metadata.structured_data = parsed.structuredData;
            metadata.role_schema = participant.persona_role;
          }

          await updateMessage(message.id, {
            content: parsed.cleanContent,
            is_streaming: false,
            metadata,
          });

          io.to(roomId).emit('message:stream', {
            messageId: message.id,
            participantId: participant.id,
            delta: '',
            done: true,
          });

          io.to(roomId).emit('message:new', {
            ...message,
            content: parsed.cleanContent,
            is_streaming: false,
            metadata,
            persona_name: participant.persona_name,
            persona_role: participant.persona_role,
            avatar_color: participant.avatar_color,
            model_slug: participant.model_slug,
          });

          // Update fullContent to clean version for turn allocator
          fullContent = parsed.cleanContent;

          resolve();
        },
        onError: reject,
      }
    );
  });

  const completionTokens = estimateTokens(fullContent);

  // Record token usage
  await recordTokenUsage({
    room_id: roomId,
    participant_id: participant.id,
    round_number: round,
    prompt_tokens: promptTokens,
    completion_tokens: completionTokens,
    model_slug: participant.model_slug,
  });

  // Handle tool calls
  if (toolCalls.length > 0) {
    for (const tc of toolCalls) {
      let args: Record<string, any>;
      try {
        args = JSON.parse(tc.function.arguments);
      } catch {
        args = { raw: tc.function.arguments };
      }

      io.to(roomId).emit('message:tool_call', {
        messageId: message.id,
        participantId: participant.id,
        toolName: tc.function.name,
        input: args,
      });

      const toolExec = await createToolExecution({
        message_id: message.id,
        tool_name: tc.function.name,
        input: args,
      });

      await updateToolExecution(toolExec.id, { status: 'running' });

      const startTime = Date.now();
      const result = await executeTool(tc.function.name, args);
      const duration = Date.now() - startTime;

      await updateToolExecution(toolExec.id, {
        output: result.data,
        status: result.success ? 'completed' : 'failed',
        duration_ms: duration,
      });

      const resultContent = typeof result.data === 'string'
        ? result.data
        : JSON.stringify(result.data, null, 2);

      const toolResultMsg = await createMessage({
        room_id: roomId,
        participant_id: participant.id,
        round_number: round,
        role: 'tool_result',
        content: resultContent.slice(0, 10000),
        metadata: { tool_name: tc.function.name, success: result.success, duration_ms: duration },
      });

      // Emit as message:new so the frontend adds it to the messages list
      io.to(roomId).emit('message:new', {
        ...toolResultMsg,
        persona_name: participant.persona_name,
        persona_role: participant.persona_role,
        avatar_color: participant.avatar_color,
        model_slug: participant.model_slug,
      });

      io.to(roomId).emit('message:tool_result', {
        messageId: message.id,
        participantId: participant.id,
        toolName: tc.function.name,
        output: result.data,
        durationMs: duration,
        success: result.success,
      });
    }

    // Continue conversation after tool calls (recursive)
    const subResult = await processParticipantTurn(participant, roomId, task, round, modeConfig, priorSummaries, io, signal, depth + 1);
    return {
      promptTokens: promptTokens + subResult.promptTokens,
      completionTokens: completionTokens + subResult.completionTokens,
      lastContent: subResult.lastContent || fullContent,
    };
  }

  return { promptTokens, completionTokens, lastContent: fullContent };
}
