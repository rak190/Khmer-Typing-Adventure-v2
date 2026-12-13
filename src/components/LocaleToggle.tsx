import { Languages } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';

export function LocaleToggle() {
  const { locale, toggleLocale } = useLocale();

  return (
    <button
      type="button"
      data-testid="locale-toggle"
      data-locale={locale}
      onClick={(e) => {
        toggleLocale();
        e.currentTarget.blur();
      }}
      title="Switch UI Language (Khmer / English)"
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-xs font-bold text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
    >
      <Languages className="h-3.5 w-3.5 text-amber-300" />
      <span className={locale === 'km' ? 'font-khmer text-amber-300' : 'text-slate-400'}>
        ខ្មែរ
      </span>
      <span className="text-slate-600">/</span>
      <span className={locale === 'en' ? 'text-amber-300' : 'text-slate-400'}>
        EN
      </span>
    </button>
  );
}
