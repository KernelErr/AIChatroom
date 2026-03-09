import { useI18n } from '../i18n/context';

const STATUS_STYLES: Record<string, { bg: string; dot: string }> = {
  pending: { bg: 'var(--bg-active)', dot: 'var(--text-tertiary)' },
  discussing: { bg: 'var(--accent-subtle)', dot: 'var(--accent)' },
  synthesizing: { bg: 'var(--warning-subtle)', dot: 'var(--warning)' },
  completed: { bg: 'var(--success-subtle)', dot: 'var(--success)' },
  failed: { bg: 'var(--error-subtle)', dot: 'var(--error)' },
};

export default function StatusBadge({ status }: { status: string }) {
  const { t } = useI18n();
  const config = STATUS_STYLES[status] || STATUS_STYLES.pending;
  const isActive = status === 'discussing' || status === 'synthesizing';

  return (
    <span
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium"
      style={{ background: config.bg, color: 'var(--text-secondary)' }}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${isActive ? 'animate-pulse' : ''}`}
        style={{ background: config.dot }}
      />
      {t(`status.${status}`)}
    </span>
  );
}
