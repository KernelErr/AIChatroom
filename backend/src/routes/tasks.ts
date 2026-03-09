import { Router, Request, Response } from 'express';
import { Server } from 'socket.io';
import { createTask, getTask, listTasks, updateTask, deleteTask } from '../models/task.js';
import { createRoom, getRoomByTaskId } from '../models/room.js';
import { createParticipant, getParticipantsByRoom, getOrCreateModel } from '../models/participant.js';
import { startDiscussion, abortEngine, isEngineRunning } from '../orchestrator/engine.js';
import { getRoomTokenUsage } from '../orchestrator/tokens.js';
import { getRoundSummaries } from '../orchestrator/summarizer.js';
import { getConvergenceHistory } from '../orchestrator/convergence.js';
import { ValidationError, NotFoundError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createTasksRouter(io: Server): Router {
  const router = Router();

  // Create task with room and participants
  router.post('/', asyncHandler(async (req: Request, res: Response) => {
    const { title, description, mode, max_rounds, participants, synthesis_model } = req.body;

    if (!title || typeof title !== 'string' || !description || typeof description !== 'string') {
      throw new ValidationError('title and description are required');
    }
    if (title.length > 200) throw new ValidationError('Title must be 200 characters or less');
    if (description.length > 5000) throw new ValidationError('Description must be 5000 characters or less');
    if (!participants || !Array.isArray(participants) || participants.length === 0) {
      throw new ValidationError('At least one participant is required');
    }
    if (participants.length > 10) throw new ValidationError('Maximum 10 participants allowed');

    const VALID_MODES = ['research', 'debate', 'brainstorm'];
    const VALID_ROLES = ['researcher', 'critic', 'synthesizer', 'creative', 'analyst'];
    const safeMode = VALID_MODES.includes(mode) ? mode : 'research';
    const safeMaxRounds = Math.max(1, Math.min(10, parseInt(max_rounds, 10) || 3));

    if (synthesis_model && (typeof synthesis_model !== 'string' || synthesis_model.length > 100)) {
      throw new ValidationError('Invalid synthesis model');
    }

    // Validate each participant
    for (const p of participants) {
      if (!p.model_slug || typeof p.model_slug !== 'string' || p.model_slug.length > 100) {
        throw new ValidationError('Each participant must have a valid model_slug');
      }
      if (p.persona_name && (typeof p.persona_name !== 'string' || p.persona_name.length > 50)) {
        throw new ValidationError('Persona name must be 50 characters or less');
      }
      if (p.persona_role && !VALID_ROLES.includes(p.persona_role)) {
        throw new ValidationError(`Invalid role: ${p.persona_role}`);
      }
      if (p.avatar_color && !/^#[0-9a-fA-F]{6}$/.test(p.avatar_color)) {
        throw new ValidationError('Avatar color must be a valid hex color');
      }
    }

    // Create task
    const task = await createTask({
      title: title.trim(),
      description: description.trim(),
      mode: safeMode,
      max_rounds: safeMaxRounds,
      synthesis_model: synthesis_model?.trim() || undefined,
    });

    // Create room
    const room = await createRoom(task.id);

    // Create participants
    const createdParticipants = [];
    for (let i = 0; i < participants.length; i++) {
      const p = participants[i];
      const model = await getOrCreateModel(p.model_slug.trim());

      const participant = await createParticipant({
        room_id: room.id,
        model_id: model.id,
        persona_name: (p.persona_name || `AI-${i + 1}`).slice(0, 50),
        persona_role: p.persona_role || 'researcher',
        avatar_color: p.avatar_color || getDefaultColor(i),
        sort_order: i,
      });
      createdParticipants.push(participant);
    }

    res.status(201).json({ task, room, participants: createdParticipants });
  }));

  // List tasks
  router.get('/', asyncHandler(async (req: Request, res: Response) => {
    const statusParam = req.query.status as string | undefined;
    const VALID_STATUSES = ['pending', 'discussing', 'synthesizing', 'completed', 'failed'];
    const status = statusParam && VALID_STATUSES.includes(statusParam) ? statusParam : undefined;
    const tasks = await listTasks(status);
    res.json({ tasks });
  }));

  // Get task detail
  router.get('/:id', asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const task = await getTask(id);
    if (!task) throw new NotFoundError('Task');

    const room = await getRoomByTaskId(task.id);
    const participants = room ? await getParticipantsByRoom(room.id) : [];

    res.json({ task, room, participants });
  }));

  // Start discussion
  router.post('/:id/start', asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const task = await getTask(id);
    if (!task) throw new NotFoundError('Task');

    if (task.status !== 'pending' && task.status !== 'failed') {
      throw new ValidationError(`Cannot start task with status: ${task.status}`);
    }

    if (isEngineRunning(task.id)) {
      throw new ValidationError('Discussion is already running');
    }

    // Reset if re-running a failed task
    if (task.status === 'failed') {
      await updateTask(task.id, { status: 'pending', current_round: 0 });
    }

    // Launch orchestrator (non-blocking)
    startDiscussion(task.id, io);

    res.json({ task: { ...task, status: 'discussing' } });
  }));

  // Stop discussion
  router.post('/:id/stop', asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const task = await getTask(id);
    if (!task) throw new NotFoundError('Task');

    const aborted = abortEngine(task.id);
    if (!aborted) {
      await updateTask(task.id, { status: 'failed' });
    }

    res.json({ task: { ...task, status: 'failed' } });
  }));

  // Get task stats (tokens, summaries, convergence)
  router.get('/:id/stats', asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const task = await getTask(id);
    if (!task) throw new NotFoundError('Task');

    const room = await getRoomByTaskId(task.id);
    if (!room) throw new NotFoundError('Room');

    const [tokenUsage, summaries, convergence] = await Promise.all([
      getRoomTokenUsage(room.id),
      getRoundSummaries(room.id),
      getConvergenceHistory(room.id),
    ]);

    res.json({
      tokens: {
        total_prompt_tokens: task.total_prompt_tokens,
        total_completion_tokens: task.total_completion_tokens,
        estimated_cost_usd: task.estimated_cost_usd,
        by_participant: tokenUsage.by_participant,
        by_round: tokenUsage.by_round,
      },
      summaries,
      convergence: {
        score: task.convergence_score,
        history: convergence,
      },
    });
  }));

  // Delete task
  router.delete('/:id', asyncHandler(async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const task = await getTask(id);
    if (!task) throw new NotFoundError('Task');

    abortEngine(task.id);
    await deleteTask(task.id);

    res.json({ success: true });
  }));

  return router;
}

const DEFAULT_COLORS = ['#6366f1', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

function getDefaultColor(index: number): string {
  return DEFAULT_COLORS[index % DEFAULT_COLORS.length];
}
