import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import * as api from '../api/client';
import { useRoom, type ChatMessage as ChatMessageType } from '../hooks/useRoom';
import { useSocket } from '../hooks/useSocket';
import { useTheme } from '../hooks/useTheme';
import { useI18n } from '../i18n/context';
import ChatMessage from '../components/ChatMessage';
import ParticipantList from '../components/ParticipantList';
import StatusBadge from '../components/StatusBadge';
import ThemeToggle from '../components/ThemeToggle';
import LocaleSwitcher from '../components/LocaleSwitcher';

export default function RoomPage() {
  const { taskId } = useParams<{ taskId: string }>();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const [task, setTask] = useState<any>(null);
  const [room, setRoom] = useState<any>(null);
  const [participants, setParticipants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const synthesisRef = useRef<HTMLDivElement>(null);
  const socket = useSocket();

  const [showScrollTop, setShowScrollTop] = useState(false);
  const [humanInput, setHumanInput] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const initialScrollDone = useRef(false);

  const { messages, streamingMessages, currentRound, thinkingParticipant } = useRoom(room?.id || null);

  const messagesByRound = useMemo(() => {
    const map = new Map<number, ChatMessageType[]>();
    for (const msg of messages) {
      const round = msg.round_number;
      if (!map.has(round)) map.set(round, []);
      map.get(round)!.push(msg);
    }
    return map;
  }, [messages]);

  useEffect(() => {
    if (!taskId) return;
    api.getTask(taskId).then((data) => {
      setTask(data.task); setRoom(data.room); setParticipants(data.participants); setLoading(false);
    }).catch(() => setLoading(false));
  }, [taskId]);

  useEffect(() => {
    const statusHandler = (data: any) => {
      if (data.taskId === taskId) {
        setTask((prev: any) => prev ? { ...prev, status: data.status, synthesis: data.synthesis || prev?.synthesis } : prev);
      }
    };
    const tokenHandler = (data: any) => {
      if (data.taskId === taskId) {
        setTask((prev: any) => prev ? {
          ...prev,
          total_prompt_tokens: data.totalPromptTokens,
          total_completion_tokens: data.totalCompletionTokens,
          estimated_cost_usd: data.estimatedCostUsd,
        } : prev);
      }
    };
    const convergenceHandler = (data: any) => {
      if (data.taskId === taskId) {
        setTask((prev: any) => prev ? { ...prev, convergence_score: data.convergenceScore } : prev);
      }
    };
    socket.on('task:status', statusHandler);
    socket.on('task:tokens', tokenHandler);
    socket.on('task:convergence', convergenceHandler);
    return () => {
      socket.off('task:status', statusHandler);
      socket.off('task:tokens', tokenHandler);
      socket.off('task:convergence', convergenceHandler);
    };
  }, [taskId, socket]);

  // Scroll to synthesis on initial load, or to bottom if no synthesis
  useEffect(() => {
    if (initialScrollDone.current || messages.length === 0) return;
    // Wait a tick for the DOM to render
    requestAnimationFrame(() => {
      if (synthesisRef.current) {
        synthesisRef.current.scrollIntoView({ behavior: 'instant' });
      } else if (chatContainerRef.current) {
        chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
      }
      initialScrollDone.current = true;
    });
  }, [messages]);

  // Auto-scroll during streaming if near bottom
  useEffect(() => {
    if (!initialScrollDone.current) return;
    const container = chatContainerRef.current;
    if (!container) return;
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 200;
    if (isNearBottom) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingMessages]);

  // Track scroll position for scroll-to-top button
  useEffect(() => {
    const container = chatContainerRef.current;
    if (!container) return;
    const onScroll = () => {
      setShowScrollTop(container.scrollTop > 400);
    };
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => container.removeEventListener('scroll', onScroll);
  }, []);

  const handleStart = async () => {
    if (!taskId || actionLoading) return;
    setActionLoading(true);
    try { await api.startTask(taskId); setTask((prev: any) => prev ? { ...prev, status: 'discussing' } : prev); }
    catch (err: any) { alert(err.message); }
    finally { setActionLoading(false); }
  };

  const handleStop = async () => {
    if (!taskId || actionLoading) return;
    setActionLoading(true);
    try { await api.stopTask(taskId); setTask((prev: any) => prev ? { ...prev, status: 'failed' } : prev); }
    catch (err: any) { alert(err.message); }
    finally { setActionLoading(false); }
  };

  // Priority 5: Human-in-the-Loop message injection
  const handleSendHumanMessage = () => {
    if (!humanInput.trim() || !room?.id) return;
    socket.emit('user:message', {
      roomId: room.id,
      content: humanInput.trim(),
      roundNumber: currentRound?.roundNumber || task?.current_round || 0,
    });
    setHumanInput('');
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
        <div className="thinking-dots flex gap-2"><span className="!w-2 !h-2" /><span className="!w-2 !h-2" /><span className="!w-2 !h-2" /></div>
      </div>
    );
  }

  if (!task || !room) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--bg-primary)' }}>
        <div className="text-center">
          <p style={{ color: 'var(--text-tertiary)' }} className="mb-4">{t('room.not_found')}</p>
          <button onClick={() => navigate('/')} className="text-indigo-500 hover:text-indigo-400 text-sm">{t('room.go_back')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex" style={{ background: 'var(--bg-primary)' }}>
      {/* Sidebar */}
      <div className="w-[280px] flex flex-col flex-shrink-0" style={{ borderRight: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}>
        <div className="p-5" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => navigate('/')}
              className="text-[12px] flex items-center gap-1.5 transition-colors"
              style={{ color: 'var(--text-tertiary)' }}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-tertiary)'; }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="15 18 9 12 15 6" />
              </svg>
              {t('room.back')}
            </button>
            <div className="flex items-center gap-2">
              <LocaleSwitcher />
              <ThemeToggle theme={theme} onToggle={toggleTheme} />
            </div>
          </div>
          <h2 className="font-semibold text-[15px] line-clamp-2 leading-snug mb-3" style={{ color: 'var(--text-primary)' }}>{task.title}</h2>
          <div className="flex items-center gap-2">
            <StatusBadge status={task.status} />
            <span className="text-[11px] capitalize" style={{ color: 'var(--text-quaternary)' }}>{t(`mode.${task.mode}`)}</span>
          </div>
          {(task.status === 'discussing' || task.status === 'synthesizing' || currentRound) && (
            <div className="mt-3">
              <div className="flex items-center justify-between text-[11px] mb-1.5" style={{ color: 'var(--text-quaternary)' }}>
                <span>{t('room.progress')}</span>
                <span>{t('task.round_progress', currentRound?.roundNumber || task.current_round || 0, task.max_rounds)}</span>
              </div>
              <div className="h-1 rounded-full overflow-hidden" style={{ background: 'var(--bg-active)' }}>
                <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-1000"
                  style={{ width: `${((currentRound?.roundNumber || task.current_round || 0) / task.max_rounds) * 100}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {/* Live stats */}
          {(task.total_prompt_tokens > 0 || task.convergence_score !== null) && (
            <div className="mb-4 px-1 space-y-2">
              {task.total_prompt_tokens > 0 && (
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-quaternary)' }}>
                  <span className="flex items-center gap-1">
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg>
                    Tokens
                  </span>
                  <span className="font-mono">{((task.total_prompt_tokens + task.total_completion_tokens) / 1000).toFixed(1)}k</span>
                </div>
              )}
              {task.estimated_cost_usd > 0 && (
                <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-quaternary)' }}>
                  <span>Cost</span>
                  <span className="font-mono">${task.estimated_cost_usd < 0.01 ? '<0.01' : task.estimated_cost_usd.toFixed(2)}</span>
                </div>
              )}
              {task.convergence_score !== null && task.convergence_score !== undefined && (
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1" style={{ color: 'var(--text-quaternary)' }}>
                    <span>Convergence</span>
                    <span className="font-mono">{Math.round(task.convergence_score * 100)}%</span>
                  </div>
                  <div className="h-1 rounded-full overflow-hidden" style={{ background: 'var(--bg-active)' }}>
                    <div className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${task.convergence_score * 100}%`,
                        background: task.convergence_score > 0.8 ? 'var(--success)' : task.convergence_score > 0.5 ? 'var(--warning)' : 'var(--accent)',
                      }} />
                  </div>
                </div>
              )}
            </div>
          )}

          <h3 className="text-[10px] font-semibold uppercase tracking-[0.08em] mb-3 px-1" style={{ color: 'var(--text-quaternary)' }}>{t('room.participants')}</h3>
          <ParticipantList participants={participants} thinkingParticipantId={thinkingParticipant} />
        </div>

        <div className="p-4" style={{ borderTop: '1px solid var(--border-subtle)' }}>
          {task.status === 'pending' && (
            <button onClick={handleStart} disabled={actionLoading}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-[13px] font-medium transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ boxShadow: 'var(--shadow-accent)' }}>
              {actionLoading ? '...' : t('room.start')}
            </button>
          )}
          {(task.status === 'discussing' || task.status === 'synthesizing') && (
            <button onClick={handleStop} disabled={actionLoading}
              className="w-full py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: 'var(--bg-active)', border: '1px solid var(--border-default)', color: 'var(--error)' }}>
              {actionLoading ? '...' : t('room.stop')}
            </button>
          )}
          {task.status === 'failed' && (
            <button onClick={handleStart} disabled={actionLoading}
              className="w-full py-2.5 rounded-xl text-[13px] font-medium transition-all duration-200 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ background: 'var(--bg-active)', border: '1px solid var(--border-default)', color: 'var(--warning)' }}>
              {actionLoading ? '...' : t('room.retry')}
            </button>
          )}
          {task.status === 'completed' && (
            <div className="text-center py-2">
              <div className="flex items-center justify-center gap-2 text-[13px] font-medium" style={{ color: 'var(--success)' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                {t('room.complete')}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="px-6 py-3.5 flex items-center justify-between glass" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-[14px] truncate" style={{ color: 'var(--text-primary)' }}>{task.title}</h2>
            <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-quaternary)' }}>{task.description}</p>
          </div>
          {task.status === 'discussing' && currentRound && (
            <div className="flex items-center gap-2 ml-4 flex-shrink-0">
              <div className="flex gap-1">
                {Array.from({ length: task.max_rounds }, (_, i) => (
                  <div key={i} className="w-2 h-2 rounded-full transition-all duration-500"
                    style={{
                      background: i < (currentRound?.roundNumber || 0) ? 'var(--accent)' : 'var(--bg-active)',
                      boxShadow: i < (currentRound?.roundNumber || 0) ? '0 0 4px var(--accent-glow)' : 'none',
                    }} />
                ))}
              </div>
            </div>
          )}
        </div>

        <div ref={chatContainerRef} className="flex-1 overflow-y-auto relative">
          {messages.length === 0 && task.status === 'pending' && (
            <div className="flex flex-col items-center justify-center h-full text-center px-6">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
                style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)' }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--text-quaternary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              </div>
              <p className="text-[14px] font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>{t('room.ready.title')}</p>
              <p className="text-[12px]" style={{ color: 'var(--text-tertiary)' }}>{t('room.ready.desc')}</p>
            </div>
          )}

          {messages.length === 0 && task.status === 'discussing' && (
            <div className="flex flex-col items-center justify-center h-full">
              <div className="thinking-dots flex gap-2 mb-3"><span className="!w-2 !h-2" /><span className="!w-2 !h-2" /><span className="!w-2 !h-2" /></div>
              <p className="text-[13px]" style={{ color: 'var(--text-tertiary)' }}>{t('room.starting')}</p>
            </div>
          )}

          <div className="py-2">
            {Array.from(messagesByRound.entries()).map(([round, roundMessages]) => (
              <div key={round}>
                {round <= task.max_rounds && (
                  <div className="flex items-center gap-4 px-6 my-5">
                    <div className="flex-1 h-px" style={{ background: 'var(--round-line)' }} />
                    <span className="text-[11px] font-medium tracking-wide flex items-center gap-2" style={{ color: 'var(--round-text)' }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                      </svg>
                      {t('room.round', round, task.max_rounds)}
                    </span>
                    <div className="flex-1 h-px" style={{ background: 'var(--round-line)' }} />
                  </div>
                )}
                {roundMessages.map((msg) => {
                  const streamContent = streamingMessages.get(msg.id);
                  const isSynthesis = msg.role === 'synthesis';
                  return (
                    <div key={msg.id} ref={isSynthesis ? synthesisRef : undefined}>
                      <ChatMessage message={msg} isStreaming={!!streamContent} streamContent={streamContent} />
                    </div>
                  );
                })}
              </div>
            ))}

            {Array.from(streamingMessages.entries()).map(([msgId, content]) => {
              if (messages.some((m) => m.id === msgId)) return null;
              const participant = participants.find((p: any) => p.id === thinkingParticipant);
              return (
                <ChatMessage key={`stream-${msgId}`}
                  message={{
                    id: msgId, room_id: room.id, participant_id: thinkingParticipant,
                    round_number: currentRound?.roundNumber || 0, role: 'assistant', content,
                    metadata: {}, is_streaming: true,
                    persona_name: participant?.persona_name || null, persona_role: participant?.persona_role || null,
                    avatar_color: participant?.avatar_color || null, model_slug: participant?.model_slug || null,
                    created_at: new Date().toISOString(),
                  }}
                  isStreaming streamContent={content} />
              );
            })}

            {thinkingParticipant && streamingMessages.size === 0 && (() => {
              const p = participants.find((p: any) => p.id === thinkingParticipant);
              if (!p) return null;
              return (
                <div className="flex gap-3 px-5 py-3 animate-fade-in">
                  <div className="w-9 h-9 rounded-full flex items-center justify-center text-white font-semibold text-[13px] flex-shrink-0"
                    style={{ background: `linear-gradient(135deg, ${p.avatar_color}, ${p.avatar_color}bb)` }}>
                    {p.persona_name[0].toUpperCase()}
                  </div>
                  <div className="flex items-center gap-3 py-2">
                    <span className="text-[13px]" style={{ color: 'var(--text-tertiary)' }}>{t('room.thinking', p.persona_name)}</span>
                    <div className="thinking-dots flex gap-[3px]"><span /><span /><span /></div>
                  </div>
                </div>
              );
            })()}
          </div>
          <div ref={messagesEndRef} className="h-4" />

          {showScrollTop && (
            <button
              onClick={() => chatContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
              className="sticky bottom-4 float-right mr-4 w-9 h-9 rounded-full flex items-center justify-center transition-all duration-200 animate-fade-in"
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-default)',
                color: 'var(--text-tertiary)',
                boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-primary)'; e.currentTarget.style.borderColor = 'var(--border-strong)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-tertiary)'; e.currentTarget.style.borderColor = 'var(--border-default)'; }}
              title={t('room.scroll_top')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="18 15 12 9 6 15" />
              </svg>
            </button>
          )}
        </div>

        {/* Priority 5: Human-in-the-Loop input bar */}
        {(task.status === 'discussing' || task.status === 'synthesizing') && (
          <div className="px-4 py-3 flex-shrink-0" style={{ borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
                style={{ background: 'linear-gradient(135deg, #9333ea, #7c3aed)' }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </div>
              <input
                type="text"
                value={humanInput}
                onChange={(e) => setHumanInput(e.target.value.slice(0, 2000))}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendHumanMessage(); } }}
                placeholder={t('room.human_input.placeholder')}
                maxLength={2000}
                className="flex-1 px-3 py-2 rounded-xl text-[13px] outline-none transition-colors"
                style={{
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-default)',
                  color: 'var(--text-primary)',
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = '#9333ea'; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--border-default)'; }}
              />
              <button
                onClick={handleSendHumanMessage}
                disabled={!humanInput.trim()}
                className="px-3 py-2 rounded-xl text-[13px] font-medium transition-all duration-200 active:scale-[0.96]"
                style={{
                  background: humanInput.trim() ? '#9333ea' : 'var(--bg-active)',
                  color: humanInput.trim() ? 'white' : 'var(--text-quaternary)',
                  cursor: humanInput.trim() ? 'pointer' : 'default',
                }}
              >
                {t('room.human_input.send')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
