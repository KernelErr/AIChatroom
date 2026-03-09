import { Server, Socket } from 'socket.io';
import { getMessagesByRoom, createMessage } from '../models/message.js';
import { logger } from '../utils/logger.js';

/**
 * Priority 5: Human-in-the-Loop — In-memory message queue per room.
 * The engine drains this queue between participant turns.
 */
const humanMessageQueue = new Map<string, Array<{ content: string; timestamp: number }>>();

export function queueHumanMessage(roomId: string, content: string): void {
  if (!humanMessageQueue.has(roomId)) humanMessageQueue.set(roomId, []);
  humanMessageQueue.get(roomId)!.push({ content, timestamp: Date.now() });
}

export function drainHumanMessages(roomId: string): Array<{ content: string; timestamp: number }> {
  const messages = humanMessageQueue.get(roomId) || [];
  humanMessageQueue.delete(roomId);
  return messages;
}

export function clearHumanQueue(roomId: string): void {
  humanMessageQueue.delete(roomId);
}

export function setupSocketHandlers(io: Server): void {
  io.on('connection', (socket: Socket) => {
    logger.debug({ socketId: socket.id }, 'Client connected');

    socket.on('join_room', async ({ roomId }: { roomId: string }) => {
      socket.join(roomId);
      logger.debug({ socketId: socket.id, roomId }, 'Client joined room');

      // Send existing messages
      try {
        const messages = await getMessagesByRoom(roomId);
        socket.emit('room:history', { roomId, messages });
      } catch (err) {
        logger.error(err, 'Failed to load room history');
      }
    });

    socket.on('leave_room', ({ roomId }: { roomId: string }) => {
      socket.leave(roomId);
      logger.debug({ socketId: socket.id, roomId }, 'Client left room');
    });

    // Priority 5: Human-in-the-Loop — User injects a message during discussion
    const humanMessageTimestamps = new Map<string, number[]>();
    socket.on('user:message', async ({ roomId, content, roundNumber }: { roomId: string; content: string; roundNumber: number }) => {
      if (!content?.trim()) return;
      if (typeof content !== 'string' || typeof roomId !== 'string') return;

      // Length limit
      const MAX_HUMAN_MSG_LENGTH = 2000;
      if (content.length > MAX_HUMAN_MSG_LENGTH) {
        socket.emit('error', { message: 'Message too long (max 2000 characters)', code: 'MSG_TOO_LONG' });
        return;
      }

      // Rate limit: max 5 messages per 30 seconds per socket
      const now = Date.now();
      const socketKey = socket.id;
      const timestamps = humanMessageTimestamps.get(socketKey) || [];
      const recent = timestamps.filter(t => now - t < 30000);
      if (recent.length >= 5) {
        socket.emit('error', { message: 'Too many messages, please wait', code: 'RATE_LIMIT' });
        return;
      }
      recent.push(now);
      humanMessageTimestamps.set(socketKey, recent);

      logger.info({ socketId: socket.id, roomId, contentLength: content.length }, 'Human message received');

      // Save to DB immediately so it shows in history
      const message = await createMessage({
        room_id: roomId,
        participant_id: null,
        round_number: roundNumber || 0,
        role: 'human',
        content: content.trim(),
      });

      // Broadcast to all clients in the room
      io.to(roomId).emit('message:new', {
        ...message,
        persona_name: 'Human Moderator',
        persona_role: 'moderator',
        avatar_color: '#9333ea',
        model_slug: null,
      });

      // Queue for the engine to pick up
      queueHumanMessage(roomId, content.trim());
    });

    socket.on('disconnect', () => {
      logger.debug({ socketId: socket.id }, 'Client disconnected');
    });
  });
}
