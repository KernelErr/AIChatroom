import dotenv from 'dotenv';
dotenv.config();

if (!process.env.OPENROUTER_API_KEY) {
  console.error('FATAL: OPENROUTER_API_KEY environment variable is required');
  process.exit(1);
}

export const config = {
  host: process.env.HOST || '0.0.0.0',
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || 'postgres://aichatroom:changeme@localhost:5432/aichatroom',
  openrouterApiKey: process.env.OPENROUTER_API_KEY,
  searxngUrl: process.env.SEARXNG_URL || 'http://localhost:8888',
  dockerHost: process.env.DOCKER_HOST || 'unix:///var/run/docker.sock',
  sandboxImage: process.env.SANDBOX_IMAGE || 'aichatroom-sandbox',
  sandboxTimeoutMs: parseInt(process.env.SANDBOX_TIMEOUT_MS || '10000', 10),
  sandboxMemoryMb: parseInt(process.env.SANDBOX_MEMORY_MB || '128', 10),
  corsOrigin: process.env.CORS_ORIGIN || '*',
};
