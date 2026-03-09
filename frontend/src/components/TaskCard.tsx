import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n/context';
import StatusBadge from './StatusBadge';

const MODE_COLORS: Record<string, string> = {
  research: '#6366f1',
  debate: '#f59e0b',
  brainstorm: '#10b981',
};

const MODE_ICONS: Record<string, React.ReactNode> = {
  research: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>,
  debate: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>,
  brainstorm: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9.663 17h4.674M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 1 1 7.072 0l-.548.547A3.374 3.374 0 0 0 12 18.469a3.374 3.374 0 0 0-.964-2.36l-.548-.548Z" /></svg>,
};

export default function TaskCard({ task, onDelete }: { task: any; onDelete?: (id: string) => void }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const color = MODE_COLORS[task.mode] || MODE_COLORS.research;
  const modeLabel = t(`mode.${task.mode}`);
  const timeAgo = getTimeAgo(t, new Date(task.created_at));

  return (
    <div
      onClick={() => navigate(`/room/${task.id}`)}
      className="group relative rounded-2xl p-5 cursor-pointer transition-all duration-200"
      style={{
        background: 'var(--bg-tertiary)',
        border: '1px solid var(--border-default)',
        boxShadow: 'var(--shadow-card)',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--border-strong)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-default)'; }}
    >
      {task.status === 'discussing' && (
        <div className="absolute top-0 left-6 right-6 h-[2px] rounded-b-full bg-gradient-to-r from-transparent via-indigo-500 to-transparent" />
      )}

      <div className="flex items-start justify-between mb-3">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: `linear-gradient(135deg, ${color}, ${color}bb)` }}
        >
          {MODE_ICONS[task.mode] || MODE_ICONS.research}
        </div>
        <StatusBadge status={task.status} />
      </div>

      <h3
        className="font-semibold text-[15px] mb-1.5 line-clamp-2 leading-snug transition-colors"
        style={{ color: 'var(--text-primary)' }}
      >
        {task.title}
      </h3>
      <p className="text-[13px] line-clamp-2 mb-4 leading-relaxed" style={{ color: 'var(--text-tertiary)' }}>
        {task.description}
      </p>

      <div className="flex items-center text-[12px]" style={{ color: 'var(--text-quaternary)' }}>
        <span className="font-medium" style={{ color: color + 'aa' }}>{modeLabel}</span>
        <span className="mx-auto">
          {task.status === 'discussing'
            ? t('task.round_progress', task.current_round, task.max_rounds)
            : t('task.rounds', task.max_rounds)}
        </span>
        <span>{timeAgo}</span>
        {onDelete && (
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(task.id); }}
            className="w-6 h-6 rounded-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all duration-200 ml-2 flex-shrink-0"
            style={{ color: 'var(--text-quaternary)' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--error)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-quaternary)'; }}
            title={t('tasks.delete.tooltip')}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

function getTimeAgo(t: (key: string, ...args: (string | number)[]) => string, date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return t('time.just_now');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t('time.minutes_ago', minutes);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('time.hours_ago', hours);
  const days = Math.floor(hours / 24);
  return t('time.days_ago', days);
}
