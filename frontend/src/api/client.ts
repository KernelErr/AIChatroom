const BASE_URL = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(data.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

// Tasks
export async function createTask(data: {
  title: string;
  description: string;
  mode: string;
  max_rounds: number;
  synthesis_model?: string;
  participants: {
    model_slug: string;
    persona_name: string;
    persona_role: string;
    avatar_color: string;
  }[];
}) {
  return request<any>('/tasks', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function getTasks(status?: string) {
  const query = status ? `?status=${status}` : '';
  return request<{ tasks: any[] }>(`/tasks${query}`);
}

export async function getTask(id: string) {
  return request<{ task: any; room: any; participants: any[] }>(`/tasks/${id}`);
}

export async function startTask(id: string) {
  return request<any>(`/tasks/${id}/start`, { method: 'POST' });
}

export async function stopTask(id: string) {
  return request<any>(`/tasks/${id}/stop`, { method: 'POST' });
}

export async function deleteTask(id: string) {
  return request<any>(`/tasks/${id}`, { method: 'DELETE' });
}

// Task stats
export async function getTaskStats(id: string) {
  return request<{
    tokens: {
      total_prompt_tokens: number;
      total_completion_tokens: number;
      estimated_cost_usd: number;
      by_participant: { participant_id: string; model_slug: string; prompt_tokens: number; completion_tokens: number }[];
      by_round: { round_number: number; prompt_tokens: number; completion_tokens: number }[];
    };
    summaries: { round_number: number; summary: string; key_claims: string[]; agreements: string[]; disagreements: string[]; open_questions: string[] }[];
    convergence: {
      score: number | null;
      history: { round_number: number; has_new_disagreement: boolean; confidence: number; reasoning: string }[];
    };
  }>(`/tasks/${id}/stats`);
}

// Rooms
export async function getRoomMessages(roomId: string) {
  return request<{ messages: any[] }>(`/rooms/${roomId}/messages`);
}

// System
export async function getModels() {
  return request<{ models: any[] }>('/models');
}

export async function getHealth() {
  return request<any>('/health');
}
