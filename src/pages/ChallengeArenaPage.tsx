import { useState } from 'react';
import {
  BookOpen,
  Clock,
  Cpu,
  FileText,
  Flame,
  GraduationCap,
  Home,
  Landmark,
  Layers,
  Play,
  ScrollText,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import {
  buildRandomChallengeItems,
  KHMER_CHALLENGE_PRESETS,
  normalizeCustomKhmerText,
  shuffleItems,
  type ChallengeCategory,
  type ChallengeDifficulty,
} from '../data/challengeTexts';
import { AppTopNav, type AppView } from '../components/AppTopNav';
import { useLocale, type TranslationKey } from '../i18n/LocaleContext';
import type { CustomTypingSession } from './ReportCardPage';

export type ChallengeArenaPageProps = {
  onNavigate: (view: AppView) => void;
  onStartCustomSession: (session: CustomTypingSession) => void;
  totalStars: number;
  maxStars: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
};

type ArenaTab = 'all' | ChallengeCategory | 'custom';
type DifficultyFilter = 'all' | ChallengeDifficulty;

const CATEGORY_TABS: ReadonlyArray<{
  id: ArenaTab;
  labelKey: TranslationKey;
  icon: typeof ScrollText;
}> = [
  { id: 'all', labelKey: 'tabAll', icon: Layers },
  { id: 'proverb', labelKey: 'tabProverbs', icon: ScrollText },
  { id: 'story', labelKey: 'tabStories', icon: BookOpen },
  { id: 'school', labelKey: 'tabSchool', icon: GraduationCap },
  { id: 'daily', labelKey: 'tabDaily', icon: Home },
  { id: 'tech', labelKey: 'tabTech', icon: Cpu },
  { id: 'heritage', labelKey: 'tabHeritage', icon: Landmark },
  { id: 'custom', labelKey: 'tabCustom', icon: FileText },
];

const DIFFICULTY_PILLS: ReadonlyArray<{
  id: DifficultyFilter;
  labelKey: TranslationKey;
}> = [
  { id: 'all', labelKey: 'diffAll' },
  { id: 'beginner', labelKey: 'diffBeginner' },
  { id: 'intermediate', labelKey: 'diffIntermediate' },
  { id: 'advanced', labelKey: 'diffAdvanced' },
  { id: 'expert', labelKey: 'diffExpert' },
];

const DIFFICULTY_BADGE_STYLES: Record<ChallengeDifficulty, string> = {
  beginner: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
  intermediate: 'border-sky-400/50 bg-sky-500/15 text-sky-300',
  advanced: 'border-amber-400/50 bg-amber-500/15 text-amber-300',
  expert: 'border-rose-400/50 bg-rose-500/15 text-rose-300',
};

const DIFFICULTY_LABEL_KEY: Record<ChallengeDifficulty, TranslationKey> = {
  beginner: 'diffBeginner',
  intermediate: 'diffIntermediate',
  advanced: 'diffAdvanced',
  expert: 'diffExpert',
};

export function ChallengeArenaPage({
  onNavigate,
  onStartCustomSession,
  totalStars,
  maxStars,
  unlockedBadgesCount,
  totalBadgesCount,
}: ChallengeArenaPageProps) {
  const { locale, t } = useLocale();
  const [activeTab, setActiveTab] = useState<ArenaTab>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>('all');
  const [shuffleOrder, setShuffleOrder] = useState<boolean>(true);
  const [durationSeconds, setDurationSeconds] = useState<60 | 180>(60);
  const [customTitle, setCustomTitle] = useState<string>('Custom Teacher Passage');
  const [customText, setCustomText] = useState<string>(
    'សួស្តីសិស្សានុសិស្សទាំងអស់គ្នា!\nយើងខិតខំហាត់វាយអក្សរខ្មែរឲ្យបានត្រឹមត្រូវ និងលឿនរហ័ស។',
  );

  const presets = KHMER_CHALLENGE_PRESETS.filter((p) => {
    const matchesCategory = activeTab === 'all' || p.category === activeTab;
    const matchesDiff =
      difficultyFilter === 'all' || p.difficulty === difficultyFilter;
    return matchesCategory && matchesDiff;
  });

  const parsedCustomItems = normalizeCustomKhmerText(customText);

  const launchCustom = () => {
    if (parsedCustomItems.length === 0) return;
    onStartCustomSession({
      mode: 'arena',
      titleEn: customTitle.trim() || 'Custom Teacher Challenge',
      titleKh: 'អត្ថបទគ្រូផ្ទាល់ខ្លួន',
      items: shuffleOrder ? shuffleItems(parsedCustomItems) : parsedCustomItems,
      durationSeconds,
    });
  };

  const launchRandomMix = () => {
    const items = buildRandomChallengeItems(difficultyFilter, 15);
    if (items.length === 0) return;
    const diffName = t(
      difficultyFilter === 'all' ? 'diffAll' : DIFFICULTY_LABEL_KEY[difficultyFilter],
    );
    onStartCustomSession({
      mode: 'arena',
      titleEn: `Random Mix (${diffName})`,
      titleKh: `ប្រកួតចម្រុះចៃដន្យ — ${diffName}`,
      items,
      durationSeconds,
    });
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <AppTopNav
        activeView="arena"
        onNavigate={onNavigate}
        totalStars={totalStars}
        maxStars={maxStars}
        unlockedBadgesCount={unlockedBadgesCount}
        totalBadgesCount={totalBadgesCount}
      />

      <main className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-6 py-4">
        {/* Header & Duration Picker */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-khmer flex items-center gap-2 text-2xl font-bold text-amber-300 leading-normal">
              <Flame className="h-6 w-6 text-orange-400" />
              {t('arenaTitle')}
            </h1>
            <p
              className={`text-xs text-slate-400 ${
                locale === 'km' ? 'font-khmer leading-normal' : ''
              }`}
            >
              {t('arenaSubtitle')}
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-2xl border border-slate-800 bg-slate-900 p-1.5">
            <Clock className="ml-2 h-4 w-4 text-sky-400" />
            <button
              type="button"
              data-testid="duration-60s"
              onClick={() => setDurationSeconds(60)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                durationSeconds === 60
                  ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/60'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('duration1m')}
            </button>
            <button
              type="button"
              data-testid="duration-180s"
              onClick={() => setDurationSeconds(180)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
                durationSeconds === 180
                  ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/60'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t('duration3m')}
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap items-center gap-1.5" role="tablist">
          {CATEGORY_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`arena-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                    : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                  {t(tab.labelKey)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Difficulty Filter Pills + Shuffle Toggle + Random Mix Quick-Start */}
        {activeTab !== 'custom' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/90 bg-slate-900/70 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {DIFFICULTY_PILLS.map((pill) => {
                const selected = difficultyFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    data-testid={`difficulty-pill-${pill.id}`}
                    onClick={() => setDifficultyFilter(pill.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      selected
                        ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                        : 'border-slate-700/80 bg-slate-950/60 text-slate-400 hover:border-slate-500 hover:text-slate-200'
                    } ${locale === 'km' ? 'font-khmer leading-normal' : ''}`}
                  >
                    {t(pill.labelKey)}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              {/* Shuffle Order Toggle Switch */}
              <button
                type="button"
                role="switch"
                aria-checked={shuffleOrder}
                data-testid="shuffle-order-toggle"
                onClick={() => setShuffleOrder((s) => !s)}
                className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/70 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-amber-400/50"
              >
                <Shuffle
                  className={`h-3.5 w-3.5 ${
                    shuffleOrder ? 'text-amber-300' : 'text-slate-500'
                  }`}
                />
                <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                  {t('shuffleOrder')}
                </span>
                <span
                  className={`relative inline-flex h-4 w-7 items-center rounded-full transition ${
                    shuffleOrder ? 'bg-amber-400' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3 w-3 transform rounded-full bg-slate-950 transition ${
                      shuffleOrder ? 'translate-x-3.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
              </button>

              {/* Random Mix Quick-Start CTA */}
              <button
                type="button"
                data-testid="random-mix-btn"
                onClick={launchRandomMix}
                className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 px-3.5 py-1.5 text-xs font-extrabold text-slate-950 shadow-md shadow-amber-500/20 transition hover:brightness-110"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                  {t('randomMixChallenge')}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Tab Content */}
        {activeTab !== 'custom' ? (
          presets.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
              No collections match the selected category and difficulty filter.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              {presets.map((preset) => (
                <div
                  key={preset.id}
                  data-testid={`preset-card-${preset.id}`}
                  className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="font-khmer text-lg font-bold text-white leading-normal">
                        {preset.titleKh}
                      </h2>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                          DIFFICULTY_BADGE_STYLES[preset.difficulty]
                        } ${locale === 'km' ? 'font-khmer normal-case leading-normal' : ''}`}
                      >
                        {t(DIFFICULTY_LABEL_KEY[preset.difficulty])}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-amber-300">
                      {preset.titleEn}
                    </div>
                    <p
                      className={`mt-1 text-xs text-slate-400 ${
                        locale === 'km' ? 'font-khmer leading-normal' : ''
                      }`}
                    >
                      {locale === 'km' ? preset.descriptionKh : preset.description}
                    </p>

                    <div className="mt-3 space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                      {preset.items.slice(0, 3).map((line, i) => (
                        <div
                          key={i}
                          className="font-khmer truncate text-sm text-slate-200 leading-loose"
                        >
                          {line}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                      {preset.items.length} passages · {durationSeconds / 60} min timed
                    </span>
                    <button
                      type="button"
                      data-testid={`launch-preset-${preset.id}`}
                      onClick={() =>
                        onStartCustomSession({
                          mode: 'arena',
                          titleEn: preset.titleEn,
                          titleKh: preset.titleKh,
                          items: shuffleOrder
                            ? shuffleItems(preset.items)
                            : [...preset.items],
                          durationSeconds,
                        })
                      }
                      className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
                    >
                      <Play className="h-3.5 w-3.5 fill-slate-950" />
                      <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                        {t('startChallenge')}
                      </span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <section className="max-w-3xl rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <div className="mb-3 flex items-center justify-between gap-4">
              <div className="flex-1">
                <label
                  htmlFor="custom-arena-title"
                  className="mb-1 block text-xs font-semibold text-slate-300"
                >
                  {t('customTitleLabel')}
                </label>
                <input
                  id="custom-arena-title"
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <label
              htmlFor="custom-arena-text"
              className="mb-1 block text-xs font-semibold text-slate-300"
            >
              {t('customTextLabel')}
            </label>
            <textarea
              id="custom-arena-text"
              data-testid="custom-teacher-textarea"
              rows={5}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="បិទភ្ជាប់អត្ថបទខ្មែរនៅទីនេះ..."
              className="font-khmer w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-base text-white outline-none focus:border-amber-400 leading-loose"
            />

            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                Detected{' '}
                <strong className="text-emerald-300">
                  {parsedCustomItems.length}
                </strong>{' '}
                NiDA-ready Khmer passage{parsedCustomItems.length === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                disabled={parsedCustomItems.length === 0}
                data-testid="launch-custom-arena-btn"
                onClick={launchCustom}
                className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5 fill-slate-950" />
                <span>{t('startCustomChallenge')}</span>
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
