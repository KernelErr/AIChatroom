import { useState, useEffect, useRef } from 'react';
import * as api from '../api/client';
import { useI18n } from '../i18n/context';

const DEFAULT_PARTICIPANTS = [
  { model_slug: 'google/gemini-3.1-flash-lite-preview', persona_name: 'Prism', persona_role: 'researcher', avatar_color: '#10b981' },
  { model_slug: 'anthropic/claude-haiku-4.5', persona_name: 'Nova', persona_role: 'critic', avatar_color: '#6366f1' },
  { model_slug: 'openai/gpt-5-nano', persona_name: 'Atlas', persona_role: 'creative', avatar_color: '#3b82f6' },
  { model_slug: 'x-ai/grok-4.1-fast', persona_name: 'Blaze', persona_role: 'analyst', avatar_color: '#f59e0b' },
];

const MODES = ['research', 'debate', 'brainstorm'] as const;
const MODE_COLORS: Record<string, string> = { research: '#6366f1', debate: '#f59e0b', brainstorm: '#10b981' };
const ROLES = ['researcher', 'critic', 'synthesizer', 'creative', 'analyst'];

const SYNTHESIS_PRESETS = [
  { slug: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4' },
  { slug: 'openai/gpt-4.1', label: 'GPT-4.1' },
  { slug: 'google/gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
  { slug: 'deepseek/deepseek-r1', label: 'DeepSeek R1' },
];
const COLORS = ['#6366f1', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateTaskModal({ open, onClose, onCreated }: Props) {
  const { t } = useI18n();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState('research');
  const [maxRounds, setMaxRounds] = useState(3);
  const [participants, setParticipants] = useState(DEFAULT_PARTICIPANTS);
  const [synthesisModel, setSynthesisModel] = useState(SYNTHESIS_PRESETS[0].slug);
  const [customModel, setCustomModel] = useState('');
  const [isCustom, setIsCustom] = useState(false);
  const [models, setModels] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getModels().then((data) => setModels(data.models)).catch(() => {});
  }, []);

  const addParticipant = () => {
    const idx = participants.length;
    const unusedModel = models.find((m: any) => !participants.some((p) => p.model_slug === m.slug));
    setParticipants([
      ...participants,
      {
        model_slug: unusedModel?.slug || models[0]?.slug || '',
        persona_name: `AI-${idx + 1}`,
        persona_role: ROLES[idx % ROLES.length],
        avatar_color: COLORS[idx % COLORS.length],
      },
    ]);
  };

  const removeParticipant = (idx: number) => {
    setParticipants(participants.filter((_, i) => i !== idx));
  };

  const updateParticipant = (idx: number, field: string, value: string) => {
    setParticipants(
      participants.map((p, i) => (i === idx ? { ...p, [field]: value } : p))
    );
  };

  const handleSubmit = async () => {
    if (!title.trim() || !description.trim()) {
      setError(t('create.error.title_desc'));
      return;
    }
    if (participants.length === 0) {
      setError(t('create.error.participants'));
      return;
    }
    setLoading(true);
    setError('');
    try {
      const finalModel = isCustom ? customModel.trim() : synthesisModel;
      await api.createTask({ title, description, mode, max_rounds: maxRounds, synthesis_model: finalModel || undefined, participants });
      onCreated();
      onClose();
      setTitle('');
      setDescription('');
      setMode('research');
      setMaxRounds(3);
      setSynthesisModel(SYNTHESIS_PRESETS[0].slug);
      setCustomModel('');
      setIsCustom(false);
      setParticipants(DEFAULT_PARTICIPANTS);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      <div
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl animate-fade-in"
        style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-default)', boxShadow: '0 25px 50px rgba(0,0,0,0.25)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 px-6 py-5 border-b border-[var(--border-subtle)] glass rounded-t-2xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[17px] font-semibold text-[var(--text-primary)] tracking-tight">{t('create.title')}</h2>
              <p className="text-[12px] text-[var(--text-quaternary)] mt-0.5">{t('create.subtitle')}</p>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-quaternary)] hover:text-[var(--text-secondary)] hover:bg-[var(--bg-active)] transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {error && (
            <div className="flex items-center gap-2 px-4 py-3 rounded-xl border text-[13px]" style={{ background: 'var(--error-subtle)', borderColor: 'var(--error-subtle)', color: 'var(--error)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" /><line x1="15" y1="9" x2="9" y2="15" /><line x1="9" y1="9" x2="15" y2="15" />
              </svg>
              {error}
            </div>
          )}

          {/* Title */}
          <div>
            <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-2 tracking-wide">{t('create.topic')}</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('create.topic.placeholder')}
              className="w-full bg-[var(--bg-input)] border border-[var(--border-default)] rounded-xl px-4 py-3 text-[14px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)] transition-colors"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-2 tracking-wide">{t('create.description')}</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('create.description.placeholder')}
              rows={3}
              className="w-full bg-[var(--bg-input)] border border-[var(--border-default)] rounded-xl px-4 py-3 text-[14px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)] transition-colors resize-none leading-relaxed"
            />
          </div>

          {/* Mode */}
          <div>
            <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-2 tracking-wide">{t('create.mode')}</label>
            <div className="grid grid-cols-3 gap-2">
              {MODES.map((key) => (
                <button
                  key={key}
                  onClick={() => setMode(key)}
                  className={`px-4 py-3 rounded-xl text-left transition-all duration-200 border ${
                    mode === key
                      ? 'border-[var(--border-strong)] bg-[var(--bg-active)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-[var(--border-default)]'
                  }`}
                >
                  <div className="text-[13px] font-medium" style={{ color: mode === key ? MODE_COLORS[key] : 'var(--text-secondary)' }}>
                    {t(`mode.${key}`)}
                  </div>
                  <div className="text-[11px] text-[var(--text-quaternary)] mt-0.5">{t(`mode.${key}.desc`)}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Rounds */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[12px] font-medium text-[var(--text-secondary)] tracking-wide">{t('create.rounds')}</label>
              <span className="text-[13px] font-semibold text-[var(--text-primary)] bg-[var(--bg-active)] px-2.5 py-0.5 rounded-lg">{maxRounds}</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={maxRounds}
              onChange={(e) => setMaxRounds(parseInt(e.target.value))}
              className="w-full accent-indigo-500 h-1"
            />
            <div className="flex justify-between text-[10px] text-[var(--text-quaternary)] mt-1">
              <span>{t('create.rounds.min')}</span>
              <span>{t('create.rounds.max')}</span>
            </div>
          </div>

          {/* Synthesis Model */}
          <div>
            <div className="mb-2">
              <label className="block text-[12px] font-medium text-[var(--text-secondary)] tracking-wide">{t('create.synthesis_model')}</label>
              <p className="text-[11px] text-[var(--text-quaternary)] mt-0.5">{t('create.synthesis_model.desc')}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              {SYNTHESIS_PRESETS.map((preset) => (
                <button
                  key={preset.slug}
                  onClick={() => { setSynthesisModel(preset.slug); setIsCustom(false); }}
                  className={`px-3 py-2.5 rounded-xl text-left transition-all duration-200 border ${
                    !isCustom && synthesisModel === preset.slug
                      ? 'border-[var(--border-strong)] bg-[var(--bg-active)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-[var(--border-default)]'
                  }`}
                >
                  <div className="text-[12px] font-medium" style={{ color: !isCustom && synthesisModel === preset.slug ? '#6366f1' : 'var(--text-secondary)' }}>
                    {preset.label}
                  </div>
                  <div className="text-[10px] text-[var(--text-quaternary)] mt-0.5 truncate">{preset.slug}</div>
                </button>
              ))}
            </div>
            <div
              className={`flex items-center gap-2 rounded-xl p-3 border transition-all duration-200 ${
                isCustom
                  ? 'border-[var(--border-strong)] bg-[var(--bg-active)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-[var(--border-default)]'
              }`}
              onClick={() => setIsCustom(true)}
            >
              <span className="text-[12px] font-medium flex-shrink-0" style={{ color: isCustom ? '#6366f1' : 'var(--text-secondary)' }}>
                {t('create.synthesis_model.custom')}
              </span>
              <input
                type="text"
                value={customModel}
                onChange={(e) => { setCustomModel(e.target.value); setIsCustom(true); }}
                onFocus={() => setIsCustom(true)}
                placeholder={t('create.synthesis_model.custom.placeholder')}
                className="flex-1 bg-transparent text-[12px] text-[var(--text-primary)] focus:outline-none"
              />
            </div>
          </div>

          {/* Participants */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-[12px] font-medium text-[var(--text-secondary)] tracking-wide">{t('create.participants')}</label>
              <button
                onClick={addParticipant}
                className="text-[12px] text-indigo-400 hover:text-indigo-300 font-medium flex items-center gap-1 transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                {t('create.participants.add')}
              </button>
            </div>
            <div className="space-y-2">
              {participants.map((p, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2.5 rounded-xl p-3 border border-[var(--border-subtle)] bg-[var(--bg-input)] hover:border-[var(--border-default)] transition-colors"
                >
                  <div className="relative group cursor-pointer">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-primary)] text-[12px] font-semibold shadow-md"
                      style={{ background: `linear-gradient(135deg, ${p.avatar_color}, ${p.avatar_color}bb)` }}
                    >
                      {p.persona_name[0]?.toUpperCase() || '?'}
                    </div>
                    <input
                      type="color"
                      value={p.avatar_color}
                      onChange={(e) => updateParticipant(idx, 'avatar_color', e.target.value)}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>

                  <input
                    type="text"
                    value={p.persona_name}
                    onChange={(e) => updateParticipant(idx, 'persona_name', e.target.value)}
                    className="bg-transparent border-b border-transparent hover:border-[var(--border-default)] focus:border-[var(--border-strong)] px-1 py-0.5 text-[13px] text-[var(--text-primary)] w-20 focus:outline-none transition-colors"
                  />

                  <ModelInput
                    value={p.model_slug}
                    onChange={(v) => updateParticipant(idx, 'model_slug', v)}
                    models={models}
                    placeholder={t('create.participants.custom_model')}
                  />

                  <select
                    value={p.persona_role}
                    onChange={(e) => updateParticipant(idx, 'persona_role', e.target.value)}
                    className="bg-[var(--bg-tertiary)] border border-[var(--border-default)] rounded-lg px-2 py-1.5 text-[12px] text-[var(--text-primary)] w-28 focus:outline-none focus:border-[var(--border-strong)] cursor-pointer appearance-none transition-colors"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{t(`role.${r}`)}</option>
                    ))}
                  </select>

                  {participants.length > 1 && (
                    <button
                      onClick={() => removeParticipant(idx)}
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--text-quaternary)] hover:text-red-400 hover:bg-red-400/10 transition-colors flex-shrink-0"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 px-6 py-4 border-t border-[var(--border-subtle)] glass rounded-b-2xl flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition-colors"
          >
            {t('create.cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[13px] font-medium transition-all duration-200 shadow-lg shadow-indigo-500/20 disabled:opacity-50 active:scale-[0.98]"
          >
            {loading ? t('create.submitting') : t('create.submit')}
          </button>
        </div>
      </div>
    </div>
  );
}

function ModelInput({ value, onChange, models, placeholder }: {
  value: string;
  onChange: (v: string) => void;
  models: any[];
  placeholder: string;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const knownModel = models.find((m: any) => m.slug === value);
  const isCustom = !knownModel && value;

  const startEditing = () => {
    setText(value);
    setEditing(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const commit = () => {
    const trimmed = text.trim();
    if (trimmed) onChange(trimmed);
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }}
        placeholder={placeholder}
        className="bg-[var(--bg-tertiary)] border border-[var(--border-strong)] rounded-lg px-2 py-1.5 text-[12px] text-[var(--text-primary)] flex-1 focus:outline-none transition-colors"
      />
    );
  }

  return (
    <div className="flex items-center gap-1 flex-1 min-w-0">
      <select
        value={knownModel ? value : '__custom__'}
        onChange={(e) => {
          if (e.target.value === '__custom__') {
            startEditing();
          } else {
            onChange(e.target.value);
          }
        }}
        className="bg-[var(--bg-tertiary)] border border-[var(--border-default)] rounded-lg px-2 py-1.5 text-[12px] text-[var(--text-primary)] flex-1 min-w-0 focus:outline-none focus:border-[var(--border-strong)] cursor-pointer appearance-none transition-colors"
      >
        {models.map((m: any) => (
          <option key={m.slug} value={m.slug}>{m.display_name}</option>
        ))}
        {isCustom && <option value="__custom__">{value}</option>}
        {!isCustom && <option value="__custom__">{placeholder}</option>}
      </select>
      {isCustom && (
        <button
          onClick={startEditing}
          className="w-6 h-6 rounded flex items-center justify-center text-[var(--text-quaternary)] hover:text-[var(--text-secondary)] flex-shrink-0"
          title="Edit"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
          </svg>
        </button>
      )}
    </div>
  );
}
