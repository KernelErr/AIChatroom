import { query } from '../db/connection.js';

export interface Task {
  id: string;
  title: string;
  description: string;
  mode: 'brainstorm' | 'debate' | 'research';
  max_rounds: number;
  status: 'pending' | 'discussing' | 'synthesizing' | 'completed' | 'failed';
  synthesis: string | null;
  current_round: number;
  total_prompt_tokens: number;
  total_completion_tokens: number;
  estimated_cost_usd: number;
  convergence_score: number | null;
  synthesis_model: string | null;
  created_at: Date;
  updated_at: Date;
}

export async function createTask(data: {
  title: string;
  description: string;
  mode: string;
  max_rounds: number;
  synthesis_model?: string;
}): Promise<Task> {
  const result = await query<Task>(
    `INSERT INTO tasks (title, description, mode, max_rounds, synthesis_model)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [data.title, data.description, data.mode, data.max_rounds, data.synthesis_model || null]
  );
  return result.rows[0];
}

export async function getTask(id: string): Promise<Task | null> {
  const result = await query<Task>(
    'SELECT * FROM tasks WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

export async function listTasks(status?: string): Promise<Task[]> {
  if (status) {
    const result = await query<Task>(
      'SELECT * FROM tasks WHERE status = $1 ORDER BY created_at DESC',
      [status]
    );
    return result.rows;
  }
  const result = await query<Task>(
    'SELECT * FROM tasks ORDER BY created_at DESC'
  );
  return result.rows;
}

export async function updateTask(
  id: string,
  data: Partial<Pick<Task, 'status' | 'synthesis' | 'current_round' | 'total_prompt_tokens' | 'total_completion_tokens' | 'estimated_cost_usd' | 'convergence_score'>>
): Promise<Task | null> {
  const fields: string[] = [];
  const values: any[] = [];
  let idx = 1;

  if (data.status !== undefined) {
    fields.push(`status = $${idx++}`);
    values.push(data.status);
  }
  if (data.synthesis !== undefined) {
    fields.push(`synthesis = $${idx++}`);
    values.push(data.synthesis);
  }
  if (data.current_round !== undefined) {
    fields.push(`current_round = $${idx++}`);
    values.push(data.current_round);
  }
  if (data.total_prompt_tokens !== undefined) {
    fields.push(`total_prompt_tokens = $${idx++}`);
    values.push(data.total_prompt_tokens);
  }
  if (data.total_completion_tokens !== undefined) {
    fields.push(`total_completion_tokens = $${idx++}`);
    values.push(data.total_completion_tokens);
  }
  if (data.estimated_cost_usd !== undefined) {
    fields.push(`estimated_cost_usd = $${idx++}`);
    values.push(data.estimated_cost_usd);
  }
  if (data.convergence_score !== undefined) {
    fields.push(`convergence_score = $${idx++}`);
    values.push(data.convergence_score);
  }

  if (fields.length === 0) return getTask(id);

  fields.push(`updated_at = now()`);
  values.push(id);

  const result = await query<Task>(
    `UPDATE tasks SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values
  );
  return result.rows[0] || null;
}

export async function deleteTask(id: string): Promise<boolean> {
  const result = await query('DELETE FROM tasks WHERE id = $1', [id]);
  return (result.rowCount ?? 0) > 0;
}
