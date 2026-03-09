import { query } from '../db/connection.js';

export interface Room {
  id: string;
  task_id: string;
  created_at: Date;
}

export async function createRoom(taskId: string): Promise<Room> {
  const result = await query<Room>(
    'INSERT INTO rooms (task_id) VALUES ($1) RETURNING *',
    [taskId]
  );
  return result.rows[0];
}

export async function getRoomByTaskId(taskId: string): Promise<Room | null> {
  const result = await query<Room>(
    'SELECT * FROM rooms WHERE task_id = $1',
    [taskId]
  );
  return result.rows[0] || null;
}

export async function getRoom(id: string): Promise<Room | null> {
  const result = await query<Room>(
    'SELECT * FROM rooms WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}
