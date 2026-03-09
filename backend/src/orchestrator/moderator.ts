import { Server } from 'socket.io';
import { getMessagesByRoom, createMessage, updateMessage } from '../models/message.js';
import { updateTask, type Task } from '../models/task.js';
import { chatCompletionStream } from '../llm/openrouter.js';
import { buildSynthesisPrompt } from './prompts.js';
import { getModeConfig } from './modes.js';
import { logger } from '../utils/logger.js';
import type { LLMMessage } from '../llm/types.js';

export async function runSynthesis(
  roomId: string,
  task: Task,
  io: Server
): Promise<string> {
  logger.info({ taskId: task.id, roomId }, 'Starting synthesis');

  await updateTask(task.id, { status: 'synthesizing' });
  io.to(roomId).emit('task:status', { taskId: task.id, status: 'synthesizing' });

  // Load all messages
  const allMessages = await getMessagesByRoom(roomId);

  // Build conversation context for synthesis
  const conversationSummary = allMessages
    .filter(m => m.role === 'assistant' || m.role === 'tool_result')
    .map(m => {
      if (m.role === 'tool_result') {
        return `[Tool Result]: ${m.content.slice(0, 500)}`;
      }
      return `[${m.persona_name || 'Unknown'} (${m.persona_role || 'participant'}) - Round ${m.round_number}]:\n${m.content}`;
    })
    .join('\n\n');

  const systemPrompt = buildSynthesisPrompt(task);
  const modeConfig = getModeConfig(task.mode);
  const synthesisModel = task.synthesis_model || modeConfig.synthesisModel;

  const messages: LLMMessage[] = [
    { role: 'system', content: systemPrompt },
    {
      role: 'user',
      content: `Here is the full group discussion:\n\n${conversationSummary}\n\nPlease synthesize the discussion into a final, comprehensive answer.`,
    },
  ];

  // Create placeholder message
  const message = await createMessage({
    room_id: roomId,
    participant_id: null,
    round_number: task.max_rounds + 1,
    role: 'synthesis',
    content: '',
    is_streaming: true,
  });

  let fullContent = '';

  await new Promise<void>((resolve, reject) => {
    chatCompletionStream(
      {
        model: synthesisModel,
        messages,
        maxTokens: 8192,
        temperature: modeConfig.synthesisTemperature,
      },
      {
        onToken: (token) => {
          fullContent += token;
          io.to(roomId).emit('message:stream', {
            messageId: message.id,
            participantId: null,
            delta: token,
            done: false,
          });
        },
        onToolCall: () => {
          // Synthesis shouldn't use tools
        },
        onDone: async (content) => {
          fullContent = content || fullContent;
          await updateMessage(message.id, { content: fullContent, is_streaming: false });
          io.to(roomId).emit('message:stream', {
            messageId: message.id,
            participantId: null,
            delta: '',
            done: true,
          });
          io.to(roomId).emit('message:new', {
            ...message,
            content: fullContent,
            is_streaming: false,
            role: 'synthesis',
          });
          resolve();
        },
        onError: (error) => {
          reject(error);
        },
      }
    );
  });

  // Update task
  await updateTask(task.id, { status: 'completed', synthesis: fullContent });
  io.to(roomId).emit('task:status', {
    taskId: task.id,
    status: 'completed',
    synthesis: fullContent,
  });

  logger.info({ taskId: task.id }, 'Synthesis completed');
  return fullContent;
}
