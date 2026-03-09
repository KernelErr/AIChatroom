import { useState, useEffect, useCallback } from 'react';
import * as api from '../api/client';
import { useSocket } from './useSocket';

export function useTasks() {
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const socket = useSocket();

  const fetchTasks = useCallback(async () => {
    try {
      const data = await api.getTasks();
      setTasks(data.tasks);
    } catch (err) {
      console.error('Failed to fetch tasks:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // Listen for task status updates
  useEffect(() => {
    const handler = (data: { taskId: string; status: string; synthesis?: string }) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === data.taskId
            ? { ...t, status: data.status, synthesis: data.synthesis || t.synthesis }
            : t
        )
      );
    };
    socket.on('task:status', handler);
    return () => { socket.off('task:status', handler); };
  }, [socket]);

  return { tasks, loading, refetch: fetchTasks };
}
