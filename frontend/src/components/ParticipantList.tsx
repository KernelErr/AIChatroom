import { useI18n } from '../i18n/context';

interface Participant {
  id: string;
  persona_name: string;
  persona_role: string;
  avatar_color: string;
  model_display_name?: string;
  model_slug?: string;
}

interface Props {
  participants: Participant[];
  thinkingParticipantId: string | null;
}

export default function ParticipantList({ participants, thinkingParticipantId }: Props) {
  const { t } = useI18n();

  return (
    <div className="space-y-1">
      {participants.map((p) => {
        const isThinking = p.id === thinkingParticipantId;
        const modelName = (p.model_display_name || p.model_slug || '').split('/').pop();
        return (
          <div key={p.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200"
            style={{ background: isThinking ? 'var(--bg-active)' : 'transparent' }}
            onMouseEnter={(e) => { if (!isThinking) e.currentTarget.style.background = 'var(--bg-hover)'; }}
            onMouseLeave={(e) => { if (!isThinking) e.currentTarget.style.background = 'transparent'; }}
          >
            <div className="relative">
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-semibold text-[12px] transition-transform duration-200"
                style={{
                  background: `linear-gradient(135deg, ${p.avatar_color}, ${p.avatar_color}bb)`,
                  boxShadow: isThinking ? `0 0 12px ${p.avatar_color}44` : `0 2px 4px ${p.avatar_color}22`,
                  transform: isThinking ? 'scale(1.05)' : 'scale(1)',
                }}
              >
                {p.persona_name[0].toUpperCase()}
              </div>
              {isThinking && (
                <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full flex items-center justify-center"
                  style={{ background: 'var(--bg-secondary)' }}>
                  <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: p.avatar_color }} />
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-[13px] truncate" style={{ color: 'var(--text-primary)' }}>{p.persona_name}</span>
                {isThinking && <div className="thinking-dots flex gap-[3px] ml-1"><span /><span /><span /></div>}
              </div>
              <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-quaternary)' }}>
                <span>{t(`role.${p.persona_role}`) || p.persona_role}</span>
                <span>&middot;</span>
                <span className="truncate">{modelName}</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
