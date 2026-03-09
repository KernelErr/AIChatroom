import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { config } from './config.js';
import { logger } from './utils/logger.js';
import { runMigrations } from './db/migrate.js';
import { createTasksRouter } from './routes/tasks.js';
import { createRoomsRouter } from './routes/rooms.js';
import { createSystemRouter } from './routes/system.js';
import { setupSocketHandlers } from './ws/handler.js';
import { AppError } from './utils/errors.js';

async function main() {
  // Run migrations
  logger.info('Running database migrations...');
  await runMigrations();
  logger.info('Migrations complete');

  const app = express();
  const httpServer = createServer(app);

  // Socket.IO
  const io = new Server(httpServer, {
    cors: {
      origin: config.corsOrigin === '*' ? '*' : config.corsOrigin.split(','),
      methods: ['GET', 'POST'],
    },
    maxHttpBufferSize: 1e6, // 1MB max message size
  });

  // Middleware
  app.use(cors({
    origin: config.corsOrigin === '*' ? '*' : config.corsOrigin.split(','),
  }));
  app.use(express.json({ limit: '1mb' }));

  // Routes
  app.use('/api/tasks', createTasksRouter(io));
  app.use('/api/rooms', createRoomsRouter());
  app.use('/api', createSystemRouter());

  // Error handler
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({ error: err.message, code: err.code });
    } else {
      logger.error(err, 'Unhandled error');
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // Socket.IO handlers
  setupSocketHandlers(io);

  // Start server
  httpServer.listen(config.port, config.host, () => {
    logger.info({ host: config.host, port: config.port }, 'AI Chatroom backend started');
  });
}

main().catch((err) => {
  logger.fatal(err, 'Failed to start server');
  process.exit(1);
});
