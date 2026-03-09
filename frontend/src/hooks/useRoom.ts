import { useState, useEffect, useRef, useCallback } from 'react';
import { useSocket } from './useSocket';

export interface ChatMessage {
  id: string;
  room_id: string;
  participant_id: string | null;
  round_number: number;
  role: string;
  content: string;
  metadata: Record<string, any>;
  is_streaming: boolean;
  persona_name: string | null;
  persona_role: string | null;
  avatar_color: string | null;
  model_slug: string | null;
  created_at: string;
}

export interface RoundInfo {
  roundNumber: number;
  totalRounds: number;
}

export interface ThinkingInfo {
  participantId: string;
}

export function useRoom(roomId: string | null) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamingMessages, setStreamingMessages] = useState<Map<string, string>>(new Map());
  const [currentRound, setCurrentRound] = useState<RoundInfo | null>(null);
  const [thinkingParticipant, setThinkingParticipant] = useState<string | null>(null);
  const [toolCalls, setToolCalls] = useState<Map<string, any>>(new Map());
  const socket = useSocket();
  const streamBufferRef = useRef(new Map<string, string>());

  // Join/leave room
  useEffect(() => {
    if (!roomId) return;
    socket.emit('join_room', { roomId });
    return () => {
      socket.emit('leave_room', { roomId });
      setMessages([]);
      setStreamingMessages(new Map());
      setCurrentRound(null);
      setThinkingParticipant(null);
    };
  }, [roomId, socket]);

  // Room history (initial load)
  useEffect(() => {
    const handler = (data: { roomId: string; messages: ChatMessage[] }) => {
      if (data.roomId === roomId) {
        setMessages(data.messages);
      }
    };
    socket.on('room:history', handler);
    return () => { socket.off('room:history', handler); };
  }, [roomId, socket]);

  // New complete message
  useEffect(() => {
    const handler = (msg: ChatMessage) => {
      setMessages((prev) => {
        // Avoid duplicates
        if (prev.some((m) => m.id === msg.id)) {
          return prev.map((m) => (m.id === msg.id ? msg : m));
        }
        return [...prev, msg];
      });
      // Clear streaming buffer for this message
      setStreamingMessages((prev) => {
        const next = new Map(prev);
        next.delete(msg.id);
        return next;
      });
      streamBufferRef.current.delete(msg.id);
      setThinkingParticipant(null);
    };
    socket.on('message:new', handler);
    return () => { socket.off('message:new', handler); };
  }, [socket]);

  // Streaming tokens
  useEffect(() => {
    const handler = (data: { messageId: string; participantId: string; delta: string; done: boolean }) => {
      if (data.done) {
        // Will be replaced by message:new
        return;
      }
      const buf = streamBufferRef.current;
      const current = buf.get(data.messageId) || '';
      buf.set(data.messageId, current + data.delta);
      setStreamingMessages(new Map(buf));
    };
    socket.on('message:stream', handler);
    return () => { socket.off('message:stream', handler); };
  }, [socket]);

  // Round events
  useEffect(() => {
    const startHandler = (data: RoundInfo & { roomId: string }) => {
      if (data.roomId === roomId) {
        setCurrentRound({ roundNumber: data.roundNumber, totalRounds: data.totalRounds });
      }
    };
    const endHandler = () => {
      // Round ended, keep the info for display
    };
    socket.on('round:start', startHandler);
    socket.on('round:end', endHandler);
    return () => {
      socket.off('round:start', startHandler);
      socket.off('round:end', endHandler);
    };
  }, [roomId, socket]);

  // Thinking indicator
  useEffect(() => {
    const handler = (data: { roomId: string; participantId: string }) => {
      if (data.roomId === roomId) {
        setThinkingParticipant(data.participantId);
      }
    };
    socket.on('participant:thinking', handler);
    return () => { socket.off('participant:thinking', handler); };
  }, [roomId, socket]);

  // Tool calls
  useEffect(() => {
    const callHandler = (data: any) => {
      setToolCalls((prev) => {
        const next = new Map(prev);
        next.set(`${data.messageId}-${data.toolName}`, {
          ...data,
          status: 'running',
        });
        return next;
      });
    };
    const resultHandler = (data: any) => {
      setToolCalls((prev) => {
        const next = new Map(prev);
        next.set(`${data.messageId}-${data.toolName}`, {
          ...data,
          status: 'completed',
        });
        return next;
      });
    };
    socket.on('message:tool_call', callHandler);
    socket.on('message:tool_result', resultHandler);
    return () => {
      socket.off('message:tool_call', callHandler);
      socket.off('message:tool_result', resultHandler);
    };
  }, [socket]);

  const clearMessages = useCallback(() => {
    setMessages([]);
    setStreamingMessages(new Map());
  }, []);

  return {
    messages,
    streamingMessages,
    currentRound,
    thinkingParticipant,
    toolCalls,
    clearMessages,
  };
}
