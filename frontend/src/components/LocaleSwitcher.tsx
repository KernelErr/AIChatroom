import { useI18n } from '../i18n/context';
import { LOCALE_LABELS } from '../i18n/locales';

const SHORT: Record<string, string> = { en: 'EN', zh: '中', ja: '日' };

export default function LocaleSwitcher() {
  const { locale, setLocale } = useI18n();
  const keys = Object.keys(LOCALE_LABELS);
  const next = () => {
    const idx = keys.indexOf(locale);
    setLocale(keys[(idx + 1) % keys.length]);
  };

  return (
    <button
      onClick={next}
      className="w-9 h-9 rounded-xl flex items-center justify-center text-[12px] font-semibold transition-colors duration-200 hover:bg-[var(--bg-hover)] border border-[var(--border-default)]"
      style={{ background: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
      title={LOCALE_LABELS[locale]}
    >
      {SHORT[locale] || locale.toUpperCase()}
    </button>
  );
}
