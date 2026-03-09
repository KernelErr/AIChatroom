import { query } from '../db/connection.js';

export interface Participant {
  id: string;
  room_id: string;
  model_id: string;
  persona_name: string;
  persona_role: 'researcher' | 'critic' | 'synthesizer' | 'creative' | 'analyst';
  avatar_color: string;
  system_prompt: string | null;
  sort_order: number;
  created_at: Date;
}

export interface ParticipantWithModel extends Participant {
  model_slug: string;
  model_display_name: string;
  model_provider: string;
  supports_tools: boolean;
  max_tokens: number;
}

export async function createParticipant(data: {
  room_id: string;
  model_id: string;
  persona_name: string;
  persona_role: string;
  avatar_color: string;
  sort_order: number;
}): Promise<Participant> {
  const result = await query<Participant>(
    `INSERT INTO participants (room_id, model_id, persona_name, persona_role, avatar_color, sort_order)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [data.room_id, data.model_id, data.persona_name, data.persona_role, data.avatar_color, data.sort_order]
  );
  return result.rows[0];
}

export async function getParticipantsByRoom(roomId: string): Promise<ParticipantWithModel[]> {
  const result = await query<ParticipantWithModel>(
    `SELECT p.*, m.slug as model_slug, m.display_name as model_display_name,
            m.provider as model_provider, m.supports_tools, m.max_tokens
     FROM participants p
     JOIN ai_models m ON p.model_id = m.id
     WHERE p.room_id = $1
     ORDER BY p.sort_order`,
    [roomId]
  );
  return result.rows;
}

export async function deleteParticipant(id: string): Promise<boolean> {
  const result = await query('DELETE FROM participants WHERE id = $1', [id]);
  return (result.rowCount ?? 0) > 0;
}

export async function getModelBySlug(slug: string) {
  const result = await query<{ id: string; slug: string; display_name: string }>(
    'SELECT * FROM ai_models WHERE slug = $1',
    [slug]
  );
  return result.rows[0] || null;
}

export async function getOrCreateModel(slug: string) {
  const existing = await getModelBySlug(slug);
  if (existing) return existing;

  // Auto-create entry for custom model slugs
  const parts = slug.split('/');
  const provider = parts.length > 1 ? parts[0] : 'custom';
  const name = parts.length > 1 ? parts.slice(1).join('/') : slug;
  const displayName = name.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

  const result = await query<{ id: string; slug: string; display_name: string }>(
    `INSERT INTO ai_models (slug, display_name, provider, supports_tools, max_tokens)
     VALUES ($1, $2, $3, true, 4096)
     ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
     RETURNING *`,
    [slug, displayName, provider]
  );
  return result.rows[0];
}

export async function listModels() {
  const result = await query('SELECT * FROM ai_models ORDER BY provider, display_name');
  return result.rows;
}
