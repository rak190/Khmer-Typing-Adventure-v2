import { useState } from 'react';
import { BookOpen, Clock, FileText, Flame, Play, ScrollText } from 'lucide-react';
import {
  KHMER_CHALLENGE_PRESETS,
  normalizeCustomKhmerText,
} from '../data/challengeTexts';
import { AppTopNav, type AppView } from '../components/AppTopNav';
import { useLocale } from '../i18n/LocaleContext';
import type { CustomTypingSession } from './ReportCardPage';

export type ChallengeArenaPageProps = {
  onNavigate: (view: AppView) => void;
  onStartCustomSession: (session: CustomTypingSession) => void;
  totalStars: number;
  maxStars: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
};

type ArenaTab = 'proverb' | 'story' | 'custom';

export function ChallengeArenaPage({
  onNavigate,
  onStartCustomSession,
  totalStars,
  maxStars,
  unlockedBadgesCount,
  totalBadgesCount,
}: ChallengeArenaPageProps) {
  const { locale, t } = useLocale();
  const [activeTab, setActiveTab] = useState<ArenaTab>('proverb');
  const [durationSeconds, setDurationSeconds] = useState<60 | 180>(60);
  const [customTitle, setCustomTitle] = useState<string>('Custom Teacher Passage');
  const [customText, setCustomText] = useState<string>(
    'សួស្តីសិស្សានុសិស្សទាំងអស់គ្នា!\nយើងខិតខំហាត់វាយអក្សរខ្មែរឲ្យបានត្រឹមត្រូវ និងលឿនរហ័ស។',
  );

  const presets = KHMER_CHALLENGE_PRESETS.filter((p) => p.category === activeTab);
  const parsedCustomItems = normalizeCustomKhmerText(customText);

  const launchCustom = () => {
    if (parsedCustomItems.length === 0) return;
    onStartCustomSession({
      mode: 'arena',
      titleEn: customTitle.trim() || 'Custom Teacher Challenge',
      titleKh: 'អត្ថបទគ្រូផ្ទាល់ខ្លួន',
      items: parsedCustomItems,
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

      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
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
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="arena-tab-proverb"
            onClick={() => setActiveTab('proverb')}
            className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
              activeTab === 'proverb'
                ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
            }`}
          >
            <ScrollText className="h-4 w-4" />
            <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
              {t('tabProverbs')}
            </span>
          </button>

          <button
            type="button"
            data-testid="arena-tab-story"
            onClick={() => setActiveTab('story')}
            className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
              activeTab === 'story'
                ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
              {t('tabStories')}
            </span>
          </button>

          <button
            type="button"
            data-testid="arena-tab-custom"
            onClick={() => setActiveTab('custom')}
            className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
              activeTab === 'custom'
                ? 'border-amber-400/70 bg-amber-400/15 text-amber-200'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
              {t('tabCustom')}
            </span>
          </button>
        </div>

        {/* Tab Content */}
        {activeTab !== 'custom' ? (
          <div className="grid grid-cols-2 gap-4">
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
              >
                <div>
                  <h2 className="font-khmer text-lg font-bold text-white leading-normal">
                    {preset.titleKh}
                  </h2>
                  <div className="text-xs font-semibold text-amber-300">
                    {preset.titleEn}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    {preset.description}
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
                        items: preset.items,
                        durationSeconds,
                      })
                    }
                    className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 transition hover:bg-emerald-400"
                  >
                    <Play className="h-3.5 w-3.5 fill-slate-950" />
                    <span>Start Challenge</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <section className="max-w-3xl rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
            <div className="mb-3 flex items-center justify-between gap-4">
              <div className="flex-1">
                <label
                  htmlFor="custom-arena-title"
                  className="mb-1 block text-xs font-semibold text-slate-300"
                >
                  Challenge Title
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
              Paste Khmer Text (one sentence or paragraph per line)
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
                <span>Start {durationSeconds / 60}-Min Custom Challenge</span>
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
