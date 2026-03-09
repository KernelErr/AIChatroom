import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { useI18n } from '../i18n/context';
import type { ChatMessage as ChatMessageType } from '../hooks/useRoom';

interface Props {
  message: ChatMessageType;
  isStreaming?: boolean;
  streamContent?: string;
}

export default function ChatMessage({ message, isStreaming, streamContent }: Props) {
  const { t } = useI18n();
  const content = streamContent || message.content;
  const isSynthesis = message.role === 'synthesis';
  const isToolResult = message.role === 'tool_result';
  const isSystem = message.role === 'system';
  const isHuman = message.role === 'human';

  if (isSystem) return null;
  if (isToolResult) return <ToolResultCard message={message} content={content} />;
  if (isSynthesis) return <SynthesisCard content={content} isStreaming={isStreaming} />;
  if (isHuman) return <HumanMessageCard content={content} createdAt={message.created_at} />;
  if (message.role === 'assistant' && !content?.trim()) return null;

  const initial = (message.persona_name || '?')[0].toUpperCase();
  const color = message.avatar_color || '#6366f1';
  const structuredData = message.metadata?.structured_data;
  const roleSchema = message.metadata?.role_schema;

  return (
    <div className="flex gap-3 px-5 py-3 animate-fade-in transition-colors"
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
    >
      <div
        className="w-9 h-9 rounded-full flex items-center justify-center text-white font-semibold text-[13px] flex-shrink-0 mt-0.5"
        style={{
          background: `linear-gradient(135deg, ${color}, ${color}bb)`,
          boxShadow: `0 2px 8px ${color}22`,
        }}
      >
        {initial}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 mb-1">
          <span className="font-semibold text-[14px]" style={{ color }}>{message.persona_name || t('chat.unknown')}</span>
          <RolePill role={message.persona_role} />
          <span className="text-[11px] font-mono" style={{ color: 'var(--text-quaternary)' }}>
            {message.model_slug?.split('/').pop()}
          </span>
          <span className="text-[11px]" style={{ color: 'var(--text-quaternary)' }}>
            {new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
        <div className="markdown-content">
          <ReactMarkdown>{content || ''}</ReactMarkdown>
          {isStreaming && <span className="typing-cursor" />}
        </div>
        {/* Priority 3: Structured data display */}
        {structuredData && !isStreaming && (
          <StructuredDataCard data={structuredData} role={roleSchema} />
        )}
      </div>
    </div>
  );
}

// --- Priority 5: Human Moderator Message ---

function HumanMessageCard({ content, createdAt }: { content: string; createdAt: string }) {
  const { t } = useI18n();
  return (
    <div className="mx-5 my-3 animate-fade-in">
      <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border-strong)', background: 'var(--bg-tertiary)' }}>
        <div className="px-4 py-3 flex items-start gap-3">
          <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #9333ea, #7c3aed)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-2 mb-1">
              <span className="font-semibold text-[14px]" style={{ color: '#9333ea' }}>{t('chat.human.label')}</span>
              <span className="text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded"
                style={{ color: '#9333ea', background: '#9333ea15' }}>
                {t('chat.human.role')}
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-quaternary)' }}>
                {new Date(createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <div className="markdown-content">
              <ReactMarkdown>{content}</ReactMarkdown>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Priority 3: Structured Data Display ---

function StructuredDataCard({ data, role }: { data: any; role: string }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);

  const getTitle = () => {
    switch (role) {
      case 'researcher': return t('chat.structured.claims');
      case 'critic': return t('chat.structured.rebuttals');
      case 'creative': return t('chat.structured.alternatives');
      case 'analyst': return t('chat.structured.assessment');
      case 'synthesizer': return t('chat.structured.synthesis');
      default: return t('chat.structured.analysis');
    }
  };

  const getCount = () => {
    if (data.claims) return data.claims.length;
    if (data.rebuttals) return data.rebuttals.length;
    if (data.alternatives) return data.alternatives.length;
    if (data.assessment) return data.assessment.length;
    if (data.synthesis) {
      return (data.synthesis.agreements?.length || 0) +
        (data.synthesis.disagreements?.length || 0) +
        (data.synthesis.merged_insights?.length || 0);
    }
    return 0;
  };

  const count = getCount();
  if (count === 0) return null;

  return (
    <div className="mt-2 rounded-lg overflow-hidden" style={{ border: '1px solid var(--border-default)' }}>
      <button
        className="w-full flex items-center justify-between px-3 py-2 text-[11px] transition-colors"
        style={{ background: 'var(--bg-hover)', color: 'var(--text-tertiary)' }}
        onClick={() => setExpanded(!expanded)}
      >
        <span className="flex items-center gap-1.5">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><line x1="3" y1="9" x2="21" y2="9" /><line x1="9" y1="21" x2="9" y2="9" />
          </svg>
          <span className="font-medium">{getTitle()}</span>
          <span style={{ color: 'var(--text-quaternary)' }}>({count})</span>
        </span>
        <span>{expanded ? t('chat.structured.hide') : t('chat.structured.show')}</span>
      </button>
      {expanded && (
        <div className="px-3 py-2 space-y-1.5" style={{ borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-secondary)' }}>
          {role === 'researcher' && data.claims?.map((c: any, i: number) => (
            <div key={i} className="flex items-start gap-2 text-[12px]">
              <ConfidenceBadge level={c.confidence} />
              <div className="flex-1 min-w-0">
                <span className="font-medium" style={{ color: 'var(--text-primary)' }}>{c.claim}</span>
                {c.evidence && (
                  <p className="mt-0.5" style={{ color: 'var(--text-tertiary)' }}>{c.evidence}</p>
                )}
              </div>
            </div>
          ))}
          {role === 'critic' && data.rebuttals?.map((r: any, i: number) => (
            <div key={i} className="flex items-start gap-2 text-[12px]">
              <SeverityBadge level={r.severity} />
              <div className="flex-1 min-w-0">
                <span style={{ color: 'var(--text-quaternary)' }}>Re: {r.target_agent}</span>
                <p style={{ color: 'var(--text-tertiary)' }} className="italic">"{r.quoted_claim}"</p>
                <p className="mt-0.5" style={{ color: 'var(--text-primary)' }}>{r.counterargument}</p>
              </div>
            </div>
          ))}
          {role === 'creative' && data.alternatives?.map((a: any, i: number) => (
            <div key={i} className="text-[12px]">
              <span className="font-medium" style={{ color: 'var(--text-primary)' }}>{a.proposal}</span>
              <p className="mt-0.5" style={{ color: 'var(--text-tertiary)' }}>{a.rationale}</p>
              {a.builds_on && (
                <p style={{ color: 'var(--text-quaternary)' }} className="text-[11px]">Builds on: {a.builds_on}</p>
              )}
            </div>
          ))}
          {role === 'analyst' && data.assessment?.map((a: any, i: number) => (
            <div key={i} className="flex items-center gap-2 text-[12px]">
              <div className="w-20 flex-shrink-0 font-medium" style={{ color: 'var(--text-primary)' }}>{a.dimension}</div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-active)' }}>
                    <div className="h-full rounded-full transition-all" style={{
                      width: `${a.rating * 100}%`,
                      background: a.rating > 0.7 ? 'var(--success)' : a.rating > 0.4 ? 'var(--warning)' : 'var(--error)',
                    }} />
                  </div>
                  <span className="font-mono text-[11px] w-8 text-right" style={{ color: 'var(--text-tertiary)' }}>
                    {(a.rating * 10).toFixed(1)}
                  </span>
                </div>
              </div>
              <span className="text-[11px] flex-shrink-0 max-w-[40%] truncate" style={{ color: 'var(--text-quaternary)' }}>{a.justification}</span>
            </div>
          ))}
          {role === 'synthesizer' && data.synthesis && (
            <div className="text-[12px] space-y-2">
              {data.synthesis.agreements?.length > 0 && (
                <div>
                  <span className="font-medium" style={{ color: 'var(--success)' }}>{t('chat.structured.agreements')}</span>
                  <ul className="mt-1 space-y-0.5 pl-4 list-disc" style={{ color: 'var(--text-secondary)' }}>
                    {data.synthesis.agreements.map((a: string, i: number) => <li key={i}>{a}</li>)}
                  </ul>
                </div>
              )}
              {data.synthesis.disagreements?.length > 0 && (
                <div>
                  <span className="font-medium" style={{ color: 'var(--error)' }}>{t('chat.structured.disagreements')}</span>
                  <ul className="mt-1 space-y-0.5 pl-4 list-disc" style={{ color: 'var(--text-secondary)' }}>
                    {data.synthesis.disagreements.map((d: string, i: number) => <li key={i}>{d}</li>)}
                  </ul>
                </div>
              )}
              {data.synthesis.merged_insights?.length > 0 && (
                <div>
                  <span className="font-medium" style={{ color: 'var(--accent)' }}>{t('chat.structured.insights')}</span>
                  <ul className="mt-1 space-y-0.5 pl-4 list-disc" style={{ color: 'var(--text-secondary)' }}>
                    {data.synthesis.merged_insights.map((m: string, i: number) => <li key={i}>{m}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ConfidenceBadge({ level }: { level: string }) {
  const colors: Record<string, { bg: string; text: string }> = {
    high: { bg: '#10b98120', text: '#10b981' },
    medium: { bg: '#f59e0b20', text: '#f59e0b' },
    low: { bg: '#ef444420', text: '#ef4444' },
  };
  const c = colors[level] || colors.medium;
  return (
    <span className="text-[10px] font-medium uppercase px-1.5 py-0.5 rounded flex-shrink-0 mt-0.5"
      style={{ background: c.bg, color: c.text }}>
      {level}
    </span>
  );
}

function SeverityBadge({ level }: { level: string }) {
  const colors: Record<string, { bg: string; text: string }> = {
    fatal: { bg: '#ef444420', text: '#ef4444' },
    major: { bg: '#f59e0b20', text: '#f59e0b' },
    minor: { bg: '#3b82f620', text: '#3b82f6' },
  };
  const c = colors[level] || colors.minor;
  return (
    <span className="text-[10px] font-medium uppercase px-1.5 py-0.5 rounded flex-shrink-0 mt-0.5"
      style={{ background: c.bg, color: c.text }}>
      {level}
    </span>
  );
}

function RolePill({ role }: { role: string | null }) {
  const { t } = useI18n();
  if (!role) return null;
  const colors: Record<string, string> = {
    researcher: '#10b981', critic: '#f59e0b', synthesizer: '#6366f1', creative: '#ec4899', analyst: '#3b82f6',
  };
  const c = colors[role] || '#666';
  return (
    <span className="text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded" style={{ color: c, background: c + '15' }}>
      {t(`role.${role}`)}
    </span>
  );
}

function ToolResultCard({ message, content }: { message: ChatMessageType; content: string }) {
  const toolName = message.metadata?.tool_name || 'tool';
  const success = message.metadata?.success !== false;
  const durationMs = message.metadata?.duration_ms;

  if (toolName === 'web_search') return <SearchResultsCard content={content} durationMs={durationMs} />;
  if (toolName === 'run_code') return <CodeResultCard content={content} durationMs={durationMs} success={success} />;

  return <GenericToolCard toolName={toolName} content={content} durationMs={durationMs} success={success} />;
}

function GenericToolCard({ toolName, content, durationMs, success }: { toolName: string; content: string; durationMs?: number; success: boolean }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="mx-5 my-2 animate-fade-in">
      <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-default)', background: 'var(--bg-secondary)' }}>
        <div
          className="flex items-center justify-between px-3 py-2 cursor-pointer"
          style={{ background: 'var(--bg-hover)' }}
          onClick={() => setExpanded(!expanded)}
        >
          <div className="flex items-center gap-2 text-[12px]">
            <span style={{ color: success ? 'var(--success)' : 'var(--error)' }}>{success ? '\u2713' : '\u2717'}</span>
            <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>{toolName}</span>
            {durationMs && <span style={{ color: 'var(--text-quaternary)' }}>{durationMs}ms</span>}
          </div>
          <span className="text-[11px]" style={{ color: 'var(--text-quaternary)' }}>{expanded ? t('chat.hide') : t('chat.show')}</span>
        </div>
        {expanded && (
          <pre className="px-3 py-2 text-[12px] font-mono whitespace-pre-wrap break-words max-h-60 overflow-y-auto"
            style={{ color: 'var(--text-secondary)', borderTop: '1px solid var(--border-subtle)' }}>
            {content.length > 2000 ? content.slice(0, 2000) + '\n...' : content}
          </pre>
        )}
      </div>
    </div>
  );
}

function SearchResultsCard({ content, durationMs }: { content: string; durationMs?: number }) {
  const { t } = useI18n();
  let results: { title?: string; url?: string; snippet?: string; content?: string }[] = [];
  try {
    const parsed = JSON.parse(content);
    results = Array.isArray(parsed) ? parsed : [];
  } catch {
    return (
      <div className="mx-5 my-2 px-4 py-2 rounded-lg text-[12px]"
        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-default)', color: 'var(--text-tertiary)' }}>
        {t('chat.search.done')}
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <div className="mx-5 my-2 px-4 py-2 rounded-lg text-[12px]"
        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-default)', color: 'var(--text-tertiary)' }}>
        {t('chat.search.empty')}
      </div>
    );
  }

  return (
    <div className="mx-5 my-2 animate-fade-in">
      <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border-default)', background: 'var(--search-card-bg)' }}>
        <div className="flex items-center gap-2 px-4 py-2.5" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-hover)' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" />
          </svg>
          <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>{t('chat.search.title')}</span>
          <span className="text-[11px]" style={{ color: 'var(--text-quaternary)' }}>&middot; {results.length !== 1 ? t('chat.search.results', results.length) : t('chat.search.result', results.length)}</span>
          {durationMs && <span className="text-[11px]" style={{ color: 'var(--text-quaternary)' }}>&middot; {(durationMs / 1000).toFixed(1)}s</span>}
        </div>
        <div>
          {results.slice(0, 5).map((result, i) => <SearchResultItem key={i} result={result} isLast={i === Math.min(results.length, 5) - 1} />)}
        </div>
      </div>
    </div>
  );
}

function SearchResultItem({ result, isLast }: { result: { title?: string; url?: string; snippet?: string; content?: string }; isLast: boolean }) {
  const { t } = useI18n();
  const [showContent, setShowContent] = useState(false);
  let domain = '';
  try { domain = result.url ? new URL(result.url).hostname.replace('www.', '') : ''; } catch {}

  return (
    <div className="px-4 py-3 transition-colors" style={{ borderBottom: isLast ? 'none' : '1px solid var(--border-subtle)' }}
      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-hover)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
    >
      <div className="flex items-start gap-3">
        <div className="w-5 h-5 rounded flex items-center justify-center flex-shrink-0 mt-0.5"
          style={{ background: 'var(--bg-active)' }}>
          <span className="text-[10px] font-medium" style={{ color: 'var(--text-tertiary)' }}>
            {domain ? domain[0].toUpperCase() : 'W'}
          </span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[11px] mb-0.5 truncate" style={{ color: 'var(--search-domain)' }}>{domain}</div>
          <div className="text-[13px] font-medium mb-1 line-clamp-1 cursor-pointer" style={{ color: 'var(--search-title)' }}>
            {result.title || result.url || 'Untitled'}
          </div>
          <div className="text-[12px] line-clamp-2 leading-relaxed" style={{ color: 'var(--search-snippet)' }}>
            {result.snippet || ''}
          </div>
          {result.content && result.content.length > 10 && (
            <button onClick={() => setShowContent(!showContent)}
              className="mt-1.5 text-[11px] transition-colors" style={{ color: 'var(--text-quaternary)' }}>
              {showContent ? t('chat.search.hide_content') : t('chat.search.show_content')}
            </button>
          )}
          {showContent && result.content && (
            <div className="mt-2 text-[12px] leading-relaxed max-h-32 overflow-y-auto rounded-lg p-3"
              style={{ color: 'var(--text-secondary)', background: 'var(--search-content-bg)', border: '1px solid var(--border-subtle)' }}>
              {result.content.slice(0, 1000)}{result.content.length > 1000 && '...'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CodeResultCard({ content, durationMs, success }: { content: string; durationMs?: number; success: boolean }) {
  const { t } = useI18n();
  let parsed: { stdout?: string; stderr?: string; exitCode?: number } = {};
  try { parsed = JSON.parse(content); } catch { parsed = { stdout: content }; }

  return (
    <div className="mx-5 my-2 animate-fade-in">
      <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${success ? 'var(--border-default)' : 'var(--error-subtle)'}`, background: 'var(--search-card-bg)' }}>
        <div className="flex items-center gap-2 px-4 py-2.5" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-hover)' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={success ? 'var(--success)' : 'var(--error)'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" />
          </svg>
          <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>{t('chat.code.title')}</span>
          {durationMs && <span className="text-[11px]" style={{ color: 'var(--text-quaternary)' }}>&middot; {durationMs}ms</span>}
          <span className="text-[11px] font-medium" style={{ color: success ? 'var(--success)' : 'var(--error)' }}>
            {success ? t('chat.code.success') : t('chat.code.exit', parsed.exitCode ?? '')}
          </span>
        </div>
        {parsed.stdout && (
          <pre className="px-4 py-3 text-[12px] font-mono whitespace-pre-wrap break-words max-h-40 overflow-y-auto"
            style={{ color: 'var(--success)' }}>{parsed.stdout}</pre>
        )}
        {parsed.stderr && (
          <pre className="px-4 py-3 text-[12px] font-mono whitespace-pre-wrap break-words max-h-40 overflow-y-auto"
            style={{ color: 'var(--error)', borderTop: '1px solid var(--border-subtle)' }}>{parsed.stderr}</pre>
        )}
      </div>
    </div>
  );
}

export function SynthesisCard({ content, isStreaming }: { content: string; isStreaming?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="mx-5 my-5 animate-fade-in">
      <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid var(--synthesis-border)', background: 'var(--synthesis-bg)' }}>
        <div className="px-6 py-4 flex items-center gap-3" style={{ borderBottom: '1px solid var(--synthesis-header-border)' }}>
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center" style={{ boxShadow: 'var(--shadow-accent)' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </div>
          <div>
            <h3 className="font-semibold text-[15px]" style={{ color: 'var(--synthesis-title)' }}>{t('chat.synthesis.title')}</h3>
            <p className="text-[11px]" style={{ color: 'var(--synthesis-subtitle)' }}>{t('chat.synthesis.subtitle')}</p>
          </div>
          {isStreaming && <div className="ml-auto thinking-dots"><span /><span /><span /></div>}
        </div>
        <div className="px-6 py-5">
          <div className="markdown-content">
            <ReactMarkdown>{content || ''}</ReactMarkdown>
            {isStreaming && !content && <span style={{ color: 'var(--text-tertiary)' }}>{t('chat.synthesis.loading')}</span>}
            {isStreaming && content && <span className="typing-cursor" />}
          </div>
        </div>
      </div>
    </div>
  );
}
