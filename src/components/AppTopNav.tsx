import { useState } from 'react';
import { Award, BarChart3, Flame, Map, Settings, Sparkles, Star, X } from 'lucide-react';
import { useDemoMode } from '../context/DemoModeContext';
import { DemoModeToggle } from './DemoModeToggle';
import { useLocale, type TranslationKey } from '../i18n/LocaleContext';
import { AudioControl } from './AudioControl';
import { LocaleToggle } from './LocaleToggle';

export type AppView = 'map' | 'play' | 'report' | 'badges' | 'arena';

export type AppTopNavProps = {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  totalStars: number;
  maxStars: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
};

const NAV_ITEMS: Array<{
  id: Exclude<AppView, 'play'>;
  labelKey: TranslationKey;
  icon: typeof Map;
}> = [
  { id: 'map', labelKey: 'navMap', icon: Map },
  { id: 'report', labelKey: 'navReport', icon: BarChart3 },
  { id: 'badges', labelKey: 'navBadges', icon: Award },
  { id: 'arena', labelKey: 'navArena', icon: Flame },
];

export function AppTopNav({
  activeView,
  onNavigate,
  totalStars,
  maxStars,
  unlockedBadgesCount,
  totalBadgesCount,
}: AppTopNavProps) {
  const { locale, t } = useLocale();
  const { demoMode } = useDemoMode();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800/90 bg-slate-950/95 px-5 py-2.5 backdrop-blur-md">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400/25 to-emerald-400/20 text-amber-300 ring-1 ring-amber-400/40">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <div
            className={`text-sm font-bold tracking-wide text-white ${
              locale === 'km' ? 'font-khmer leading-normal' : ''
            }`}
          >
            {t('appTitle')} <span className="text-amber-300">v2</span>
          </div>
          <div className="font-khmer text-[11px] leading-tight text-slate-400">
            {t('appSubtitle')}
          </div>
        </div>
      </div>

      {/* Primary Navigation Tabs */}
      <nav className="flex items-center gap-1.5" aria-label="Main Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`nav-${item.id}`}
              onClick={() => onNavigate(item.id)}
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/60 shadow-sm shadow-amber-500/10'
                  : 'text-slate-300 hover:bg-slate-900 hover:text-white'
              } ${locale === 'km' ? 'font-khmer leading-normal' : ''}`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t(item.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Stars, Badges, Language Toggle, Persistent Mute/Volume */}
      <div className="flex items-center gap-2">
        <div
          className="flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-xs font-bold text-amber-200"
          title="Total Stars Earned Across All 54 Levels"
        >
          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-300" />
          <span>
            {totalStars} / {maxStars}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('badges')}
          className="flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-400/20"
          title="Cultural & Mastery Badges"
        >
          <Award className="h-3.5 w-3.5 text-emerald-300" />
          <span>
            {unlockedBadgesCount} / {totalBadgesCount}
          </span>
        </button>

        <LocaleToggle />
        <AudioControl />
        {demoMode && (
          <span
            data-testid="demo-badge"
            className="rounded-lg border border-amber-400/60 bg-amber-400/15 px-2 py-1 text-[10px] font-extrabold tracking-wider text-amber-300"
          >
            DEMO
          </span>
        )}
        <button
          type="button"
          data-testid="nav-settings-btn"
          aria-label="Settings"
          onClick={() => setSettingsOpen(true)}
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>

      {settingsOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm"
          data-testid="settings-modal"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSettingsOpen(false);
          }}
        >
          <div className="w-96 rounded-2xl border border-amber-400/45 bg-[#141833] p-4 text-slate-100 shadow-2xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-700/70 pb-2">
              <span className="text-xs font-extrabold tracking-wider text-amber-300 uppercase">
                Settings
              </span>
              <button
                type="button"
                aria-label="Close settings"
                onClick={() => setSettingsOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <DemoModeToggle />
          </div>
        </div>
      )}
    </header>
  );
}
