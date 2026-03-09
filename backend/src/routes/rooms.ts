import { Router, Request, Response } from 'express';
import { getRoom } from '../models/room.js';
import { getParticipantsByRoom } from '../models/participant.js';
import { getMessagesByRoom } from '../models/message.js';
import { NotFoundError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createRoomsRouter(): Router {
  const router = Router();

  // Get room with participants
  router.get('/:id', asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const room = await getRoom(id);
    if (!room) throw new NotFoundError('Room');

    const participants = await getParticipantsByRoom(room.id);
    res.json({ room, participants });
  }));

  // Get room messages
  router.get('/:id/messages', asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const room = await getRoom(id);
    if (!room) throw new NotFoundError('Room');

    const roundParam = req.query.round ? parseInt(req.query.round as string, 10) : undefined;
    const round = (roundParam !== undefined && !isNaN(roundParam) && roundParam > 0) ? roundParam : undefined;
    const messages = await getMessagesByRoom(room.id, round);
    res.json({ messages });
  }));

  return router;
}
