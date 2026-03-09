import OpenAI from 'openai';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import type { LLMMessage, LLMToolCall } from './types.js';

const client = new OpenAI({
  baseURL: 'https://openrouter.ai/api/v1',
  apiKey: config.openrouterApiKey,
  defaultHeaders: {
    'HTTP-Referer': 'https://github.com/KernelErr/AIChatroom',
    'X-Title': 'AI Chatroom',
  },
});

export interface StreamCallbacks {
  onToken: (token: string) => void;
  onToolCall: (toolCall: LLMToolCall) => void;
  onDone: (fullContent: string, toolCalls: LLMToolCall[]) => void;
  onError: (error: Error) => void;
}

export async function chatCompletionStream(params: {
  model: string;
  messages: LLMMessage[];
  tools?: any[];
  maxTokens?: number;
  temperature?: number;
}, callbacks: StreamCallbacks): Promise<void> {
  try {
    const requestParams: any = {
      model: params.model,
      messages: params.messages as any,
      stream: true,
      max_tokens: params.maxTokens || 4096,
      temperature: params.temperature ?? 0.7,
    };

    if (params.tools && params.tools.length > 0) {
      requestParams.tools = params.tools;
      requestParams.tool_choice = 'auto';
    }

    const stream = await client.chat.completions.create(requestParams);

    let fullContent = '';
    const toolCallAccumulator = new Map<number, {
      id: string;
      type: 'function';
      function: { name: string; arguments: string };
    }>();

    for await (const chunk of stream as any) {
      const choice = chunk.choices?.[0];
      if (!choice) continue;

      const delta = choice.delta;

      // Accumulate content
      if (delta?.content) {
        fullContent += delta.content;
        callbacks.onToken(delta.content);
      }

      // Accumulate tool calls
      if (delta?.tool_calls) {
        for (const tc of delta.tool_calls) {
          const idx = tc.index ?? 0;
          if (!toolCallAccumulator.has(idx)) {
            toolCallAccumulator.set(idx, {
              id: tc.id || '',
              type: 'function',
              function: { name: '', arguments: '' },
            });
          }
          const acc = toolCallAccumulator.get(idx)!;
          if (tc.id) acc.id = tc.id;
          if (tc.function?.name) acc.function.name += tc.function.name;
          if (tc.function?.arguments) acc.function.arguments += tc.function.arguments;
        }
      }

      // Check if done
      if (choice.finish_reason) {
        const toolCalls = Array.from(toolCallAccumulator.values());
        if (toolCalls.length > 0) {
          for (const tc of toolCalls) {
            callbacks.onToolCall(tc);
          }
        }
        callbacks.onDone(fullContent, toolCalls);
        return;
      }
    }

    // If stream ends without finish_reason
    const toolCalls = Array.from(toolCallAccumulator.values());
    callbacks.onDone(fullContent, toolCalls);
  } catch (error: any) {
    logger.error(error, 'OpenRouter streaming error');
    callbacks.onError(error);
  }
}

export async function chatCompletion(params: {
  model: string;
  messages: LLMMessage[];
  tools?: any[];
  maxTokens?: number;
  temperature?: number;
}): Promise<{ content: string; toolCalls: LLMToolCall[] }> {
  const requestParams: any = {
    model: params.model,
    messages: params.messages as any,
    max_tokens: params.maxTokens || 4096,
    temperature: params.temperature ?? 0.7,
  };

  if (params.tools && params.tools.length > 0) {
    requestParams.tools = params.tools;
    requestParams.tool_choice = 'auto';
  }

  const response = await client.chat.completions.create(requestParams);
  const choice = (response as any).choices?.[0];

  return {
    content: choice?.message?.content || '',
    toolCalls: choice?.message?.tool_calls || [],
  };
}
