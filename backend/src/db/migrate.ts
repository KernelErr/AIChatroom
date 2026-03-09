import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { pool, query } from './connection.js';
import { logger } from '../utils/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function runMigrations() {
  // Create migrations tracking table
  await query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      filename TEXT NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  // Find migration files
  const migrationsDir = path.join(__dirname, 'migrations');
  let files: string[];
  try {
    files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();
  } catch {
    // In production, migrations might be alongside the compiled JS
    const altDir = path.join(__dirname, '..', 'db', 'migrations');
    files = fs.readdirSync(altDir)
      .filter(f => f.endsWith('.sql'))
      .sort();
    // Reassign for reading below
    Object.defineProperty(runMigrations, '_dir', { value: altDir });
  }

  const dir = (runMigrations as any)._dir || migrationsDir;

  // Check which are already applied
  const applied = await query<{ filename: string }>(
    'SELECT filename FROM schema_migrations'
  );
  const appliedSet = new Set(applied.rows.map(r => r.filename));

  for (const file of files) {
    if (appliedSet.has(file)) {
      logger.debug(`Migration ${file} already applied, skipping`);
      continue;
    }

    logger.info(`Applying migration: ${file}`);
    const sql = fs.readFileSync(path.join(dir, file), 'utf-8');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query(
        'INSERT INTO schema_migrations (filename) VALUES ($1)',
        [file]
      );
      await client.query('COMMIT');
      logger.info(`Migration ${file} applied successfully`);
    } catch (err) {
      await client.query('ROLLBACK');
      logger.error(err, `Migration ${file} failed`);
      throw err;
    } finally {
      client.release();
    }
  }

  logger.info('All migrations applied');
}

// Run directly if called as script
if (process.argv[1]?.includes('migrate')) {
  runMigrations()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}
