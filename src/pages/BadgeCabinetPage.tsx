import {
  Award,
  BookOpen,
  CheckCircle2,
  Crown,
  Flame,
  Flower2,
  Gauge,
  Landmark,
  Lock,
  Sparkles,
  Swords,
  Waves,
} from 'lucide-react';
import { useMemo } from 'react';
import type { CulturalBadgeStatus } from '../data/badges';
import { CULTURAL_TREASURES } from '../data/dailyMissions';
import { progressStore } from '../storage/progressStore';
import { AppTopNav, type AppView } from '../components/AppTopNav';
import { useLocale } from '../i18n/LocaleContext';

export type BadgeCabinetPageProps = {
  badges: CulturalBadgeStatus[];
  onNavigate: (view: AppView) => void;
  totalStars: number;
  maxStars: number;
};

function BadgeIcon({ icon }: { icon: CulturalBadgeStatus['icon'] }) {
  switch (icon) {
    case 'temple':
      return <Landmark className="h-6 w-6" />;
    case 'naga':
      return <Waves className="h-6 w-6" />;
    case 'garuda':
      return <Sparkles className="h-6 w-6" />;
    case 'library':
      return <BookOpen className="h-6 w-6" />;
    case 'volcano':
      return <Flame className="h-6 w-6" />;
    case 'angkor':
      return <Crown className="h-6 w-6" />;
    case 'lotus':
      return <Flower2 className="h-6 w-6" />;
    case 'sword':
      return <Swords className="h-6 w-6" />;
    case 'tuktuk':
      return <Gauge className="h-6 w-6" />;
    case 'coeng':
    default:
      return <Award className="h-6 w-6" />;
  }
}

export function BadgeCabinetPage({
  badges,
  onNavigate,
  totalStars,
  maxStars,
}: BadgeCabinetPageProps) {
  const { locale, t } = useLocale();
  const dailyState = useMemo(() => progressStore.getDailyMissionsState(), []);
  const unlockedTreasures = useMemo(
    () => new Set(dailyState.unlockedTreasureIds),
    [dailyState.unlockedTreasureIds],
  );
  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const worldBadges = badges.filter((b) => b.category === 'world');
  const masteryBadges = badges.filter((b) => b.category === 'mastery');

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <AppTopNav
        activeView="badges"
        onNavigate={onNavigate}
        totalStars={totalStars}
        maxStars={maxStars}
        unlockedBadgesCount={unlockedCount}
        totalBadgesCount={badges.length}
      />

      <main className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-khmer text-2xl font-bold text-amber-300 leading-normal">
              {t('badgeCabinetTitle')}
            </h1>
            <p
              className={`text-xs text-slate-400 ${
                locale === 'km' ? 'font-khmer leading-normal' : ''
              }`}
            >
              {t('badgeCabinetSubtitle')}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm font-bold text-amber-200">
            {unlockedCount} / {badges.length} {t('badgesUnlockedLabel')}
          </div>
        </div>

        {/* Mastery Badges */}
        <section>
          <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            Khmer Typing Mastery Badges
          </h2>
          <div className="grid grid-cols-4 gap-3" data-testid="mastery-badges-grid">
            {masteryBadges.map((badge) => {
              const pct = Math.min(
                100,
                Math.round((badge.progressCurrent / Math.max(1, badge.progressTarget)) * 100),
              );
              return (
                <div
                  key={badge.id}
                  data-testid={`badge-card-${badge.id}`}
                  data-unlocked={badge.unlocked ? 'true' : 'false'}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    badge.unlocked
                      ? 'border-amber-400/60 bg-gradient-to-b from-amber-500/15 to-slate-900 shadow-lg shadow-amber-500/10'
                      : 'border-slate-800 bg-slate-900/70'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                          badge.unlocked
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-slate-800 text-slate-500'
                        }`}
                      >
                        <BadgeIcon icon={badge.icon} />
                      </div>
                      {badge.unlocked ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      ) : (
                        <Lock className="h-4 w-4 text-slate-600" />
                      )}
                    </div>
                    <h3 className="font-khmer mt-3 text-sm font-bold text-white leading-normal">
                      {badge.titleKh}
                    </h3>
                    <div className="text-xs font-semibold text-amber-200/90">
                      {badge.titleEn}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {badge.description}
                    </p>
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-slate-300">
                      <span>{badge.progressLabel}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          badge.unlocked ? 'bg-emerald-400' : 'bg-amber-400/70'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 6 World Guardian Badges */}
        <section>
          <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            6 World Guardian Badges
          </h2>
          <div className="grid grid-cols-3 gap-3" data-testid="world-badges-grid">
            {worldBadges.map((badge) => {
              const pct = Math.min(
                100,
                Math.round((badge.progressCurrent / Math.max(1, badge.progressTarget)) * 100),
              );
              return (
                <div
                  key={badge.id}
                  data-testid={`badge-card-${badge.id}`}
                  data-unlocked={badge.unlocked ? 'true' : 'false'}
                  className={`flex items-center gap-4 rounded-2xl border p-4 ${
                    badge.unlocked
                      ? 'border-emerald-400/60 bg-gradient-to-r from-emerald-500/15 to-slate-900'
                      : 'border-slate-800 bg-slate-900/70'
                  }`}
                >
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
                      badge.unlocked
                        ? 'bg-emerald-400/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    <BadgeIcon icon={badge.icon} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-khmer truncate text-sm font-bold text-white leading-normal">
                        {badge.titleKh}
                      </span>
                      {badge.unlocked ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-slate-600" />
                      )}
                    </div>
                    <div className="text-xs text-amber-200/80">{badge.titleEn}</div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          badge.unlocked ? 'bg-emerald-400' : 'bg-sky-400/70'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1 text-[10px] text-slate-400">
                      {badge.progressLabel}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Cambodian Cultural Treasures (X / 8) */}
        <section>
          <div className="mb-2.5 flex items-center justify-between">
            <div>
              <h2
                className={`text-xs font-bold uppercase tracking-wider text-amber-300 ${
                  locale === 'km' ? 'font-khmer normal-case leading-normal' : ''
                }`}
              >
                {t('culturalTreasuresHeading')} ({unlockedTreasures.size} /{' '}
                {CULTURAL_TREASURES.length})
              </h2>
              <p
                className={`text-[11px] text-slate-400 ${
                  locale === 'km' ? 'font-khmer leading-normal' : ''
                }`}
              >
                {t('culturalTreasuresSubtitle')}
              </p>
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-orange-400/40 bg-orange-400/10 px-3 py-1 text-xs font-bold text-orange-200">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              <span>
                {dailyState.currentStreak}d {t('dailyStreakLabel')}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3" data-testid="cultural-treasures-grid">
            {CULTURAL_TREASURES.map((treasure) => {
              const unlocked = unlockedTreasures.has(treasure.id);
              return (
                <div
                  key={treasure.id}
                  data-testid={`treasure-card-${treasure.id}`}
                  data-unlocked={unlocked ? 'true' : 'false'}
                  className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                    unlocked
                      ? 'border-amber-400/60 bg-gradient-to-b from-amber-500/15 to-slate-900 shadow-lg shadow-amber-500/10'
                      : 'border-slate-800 bg-slate-900/70 opacity-75'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div
                        className={`flex h-11 w-11 items-center justify-center rounded-xl text-2xl ${
                          unlocked
                            ? 'bg-amber-400/20'
                            : 'bg-slate-800 grayscale opacity-50'
                        }`}
                      >
                        {treasure.icon}
                      </div>
                      {unlocked ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      ) : (
                        <Lock className="h-4 w-4 text-slate-600" />
                      )}
                    </div>
                    <h3 className="font-khmer mt-3 text-sm font-bold text-white leading-normal">
                      {treasure.titleKh}
                    </h3>
                    <div className="text-xs font-semibold text-amber-200/90">
                      {treasure.titleEn}
                    </div>
                    <p
                      className={`mt-1 text-[11px] text-slate-400 ${
                        locale === 'km' ? 'font-khmer leading-normal' : ''
                      }`}
                    >
                      {locale === 'km' ? treasure.descriptionKh : treasure.descriptionEn}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
