import { Router, Request, Response } from 'express';
import { listModels } from '../models/participant.js';
import { testConnection } from '../db/connection.js';
import { config } from '../config.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createSystemRouter(): Router {
  const router = Router();

  // List available models
  router.get('/models', asyncHandler(async (_req: Request, res: Response) => {
    const models = await listModels();
    res.json({ models });
  }));

  // Health check
  router.get('/health', asyncHandler(async (_req: Request, res: Response) => {
    const dbOk = await testConnection();

    let searxngOk = false;
    try {
      const resp = await fetch(`${config.searxngUrl}/search?q=test&format=json`);
      searxngOk = resp.ok;
    } catch {
      searxngOk = false;
    }

    res.json({
      status: dbOk ? 'ok' : 'degraded',
      db: dbOk,
      searxng: searxngOk,
    });
  }));

  return router;
}
