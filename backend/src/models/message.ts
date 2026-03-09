import { query } from '../db/connection.js';

export interface Message {
  id: string;
  room_id: string;
  participant_id: string | null;
  round_number: number;
  role: 'system' | 'assistant' | 'tool_call' | 'tool_result' | 'synthesis' | 'human';
  content: string;
  metadata: Record<string, any>;
  is_streaming: boolean;
  created_at: Date;
}

export interface MessageWithParticipant extends Message {
  persona_name: string | null;
  persona_role: string | null;
  avatar_color: string | null;
  model_slug: string | null;
}

export async function createMessage(data: {
  room_id: string;
  participant_id: string | null;
  round_number: number;
  role: string;
  content: string;
  metadata?: Record<string, any>;
  is_streaming?: boolean;
}): Promise<Message> {
  const result = await query<Message>(
    `INSERT INTO messages (room_id, participant_id, round_number, role, content, metadata, is_streaming)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      data.room_id,
      data.participant_id,
      data.round_number,
      data.role,
      data.content,
      JSON.stringify(data.metadata || {}),
      data.is_streaming || false,
    ]
  );
  return result.rows[0];
}

export async function updateMessage(
  id: string,
  data: { content?: string; is_streaming?: boolean; metadata?: Record<string, any> }
): Promise<Message | null> {
  const fields: string[] = [];
  const values: any[] = [];
  let idx = 1;

  if (data.content !== undefined) {
    fields.push(`content = $${idx++}`);
    values.push(data.content);
  }
  if (data.is_streaming !== undefined) {
    fields.push(`is_streaming = $${idx++}`);
    values.push(data.is_streaming);
  }
  if (data.metadata !== undefined) {
    fields.push(`metadata = $${idx++}`);
    values.push(JSON.stringify(data.metadata));
  }

  if (fields.length === 0) return null;
  values.push(id);

  const result = await query<Message>(
    `UPDATE messages SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`,
    values
  );
  return result.rows[0] || null;
}

export async function getMessagesByRoom(
  roomId: string,
  roundNumber?: number
): Promise<MessageWithParticipant[]> {
  let sql = `
    SELECT m.*, p.persona_name, p.persona_role, p.avatar_color,
           am.slug as model_slug
    FROM messages m
    LEFT JOIN participants p ON m.participant_id = p.id
    LEFT JOIN ai_models am ON p.model_id = am.id
    WHERE m.room_id = $1
  `;
  const params: any[] = [roomId];

  if (roundNumber !== undefined) {
    sql += ' AND m.round_number = $2';
    params.push(roundNumber);
  }

  sql += ' ORDER BY m.created_at ASC';

  const result = await query<MessageWithParticipant>(sql, params);
  return result.rows;
}

export async function createToolExecution(data: {
  message_id: string;
  tool_name: string;
  input: Record<string, any>;
}) {
  const result = await query(
    `INSERT INTO tool_executions (message_id, tool_name, input)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [data.message_id, data.tool_name, JSON.stringify(data.input)]
  );
  return result.rows[0];
}

export async function updateToolExecution(
  id: string,
  data: { output?: Record<string, any>; status?: string; duration_ms?: number }
) {
  const fields: string[] = [];
  const values: any[] = [];
  let idx = 1;

  if (data.output !== undefined) {
    fields.push(`output = $${idx++}`);
    values.push(JSON.stringify(data.output));
  }
  if (data.status !== undefined) {
    fields.push(`status = $${idx++}`);
    values.push(data.status);
  }
  if (data.duration_ms !== undefined) {
    fields.push(`duration_ms = $${idx++}`);
    values.push(data.duration_ms);
  }

  if (fields.length === 0) return;
  values.push(id);

  await query(
    `UPDATE tool_executions SET ${fields.join(', ')} WHERE id = $${idx}`,
    values
  );
}
