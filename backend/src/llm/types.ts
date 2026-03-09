export interface LLMMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  tool_calls?: LLMToolCall[];
  tool_call_id?: string;
}

export interface LLMToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface LLMCompletionParams {
  model: string;
  messages: LLMMessage[];
  tools?: any[];
  tool_choice?: 'auto' | 'none';
  max_tokens?: number;
  stream?: boolean;
  temperature?: number;
}

export interface LLMStreamDelta {
  content: string | null;
  tool_calls?: Partial<LLMToolCall>[];
  finish_reason: string | null;
}
