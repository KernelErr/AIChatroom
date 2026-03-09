import { useState } from 'react';
import { useTasks } from '../hooks/useTasks';
import { useTheme } from '../hooks/useTheme';
import { useI18n } from '../i18n/context';
import * as api from '../api/client';
import TaskCard from '../components/TaskCard';
import CreateTaskModal from '../components/CreateTaskModal';
import ThemeToggle from '../components/ThemeToggle';
import LocaleSwitcher from '../components/LocaleSwitcher';

export default function TaskListPage() {
  const { tasks, loading, refetch } = useTasks();
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();
  const [showCreate, setShowCreate] = useState(false);

  const handleDelete = async (id: string) => {
    if (!confirm(t('tasks.delete.confirm'))) return;
    try { await api.deleteTask(id); refetch(); }
    catch (err: any) { alert(err.message); }
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-primary)' }}>
      <header className="sticky top-0 z-10 glass" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center" style={{ boxShadow: 'var(--shadow-accent)' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <div>
              <h1 className="text-[18px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>{t('app.title')}</h1>
              <p className="text-[11px] tracking-wide" style={{ color: 'var(--text-quaternary)' }}>{t('app.subtitle')}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <LocaleSwitcher />
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
            <button
              onClick={() => setShowCreate(true)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-[13px] font-medium transition-all duration-200 flex items-center gap-2 active:scale-[0.98]"
              style={{ boxShadow: 'var(--shadow-accent)' }}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              {t('tasks.new')}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        {loading ? (
          <div className="flex items-center justify-center py-32">
            <div className="thinking-dots flex gap-2"><span className="!w-2 !h-2" /><span className="!w-2 !h-2" /><span className="!w-2 !h-2" /></div>
          </div>
        ) : tasks.length === 0 ? (
          <div className="text-center py-32">
            <div className="w-16 h-16 rounded-3xl flex items-center justify-center mx-auto mb-5"
              style={{ background: 'var(--bg-tertiary)', border: '1px solid var(--border-default)' }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--text-quaternary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <h2 className="text-[17px] font-semibold mb-2 tracking-tight" style={{ color: 'var(--text-primary)' }}>{t('tasks.empty.title')}</h2>
            <p className="text-[13px] mb-8 max-w-sm mx-auto leading-relaxed" style={{ color: 'var(--text-tertiary)' }}>
              {t('tasks.empty.desc')}
            </p>
            <button onClick={() => setShowCreate(true)}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-[13px] font-medium transition-all duration-200 active:scale-[0.98]"
              style={{ boxShadow: 'var(--shadow-accent)' }}>
              {t('tasks.empty.cta')}
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tasks.map((task) => <TaskCard key={task.id} task={task} onDelete={handleDelete} />)}
          </div>
        )}
      </main>

      <CreateTaskModal open={showCreate} onClose={() => setShowCreate(false)} onCreated={refetch} />
    </div>
  );
}
