import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Flame,
  Lock,
  Play,
  Sparkles,
  Star,
  Swords,
} from 'lucide-react';
import {
  buildAdventureWorlds,
  categoryBanners,
  getLessonState,
  getWorldProgress,
  getWorldStars,
  isWorldComplete,
  isWorldUnlocked,
  mapNodeLayout,
  type AdventureLesson,
  type AdventureWorld,
  type AdventureNodeId,
} from '../data/adventureWorlds';
import { getWorldBossArt } from '../data/bosses';
import { getWorldBackdropUrl } from '../assets/assetManifest';
import { useDemoMode } from '../context/DemoModeContext';
import { lessonCurriculum } from '../data/lessonCurriculum';
import { getWorldVisualTheme } from '../games/worldThemes';
import { progressStore } from '../storage/progressStore';
import {
  CULTURAL_TREASURES,
  getDailyMissionsForDate,
} from '../data/dailyMissions';
import { AppTopNav, type AppView } from '../components/AppTopNav';
import { useLocale } from '../i18n/LocaleContext';

export type PlayTarget = {
  worldId: number;
  levelId: AdventureNodeId;
  stageIndex: number;
};

export type WorldMapPageProps = {
  onNavigate: (view: AppView) => void;
  onStartStage: (target: PlayTarget) => void;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
};

const NODE_TONE_COLORS = {
  green: { fill: '#10b981', stroke: '#6ee7b7' },
  gold: { fill: '#f59e0b', stroke: '#fde68a' },
  purple: { fill: '#8b5cf6', stroke: '#ddd6fe' },
  blue: { fill: '#0ea5e9', stroke: '#bae6fd' },
  red: { fill: '#e11d48', stroke: '#fecdd3' },
  gray: { fill: '#475569', stroke: '#94a3b8' },
} as const;

const BANNER_TONE_CLASSES: Record<string, string> = {
  green: 'fill-emerald-950/90 stroke-emerald-400/70 text-emerald-200',
  gold: 'fill-amber-950/90 stroke-amber-400/70 text-amber-200',
  purple: 'fill-violet-950/90 stroke-violet-400/70 text-violet-200',
  blue: 'fill-sky-950/90 stroke-sky-400/70 text-sky-200',
  red: 'fill-rose-950/90 stroke-rose-400/80 text-rose-200',
};

export function findNextCurriculumStage(): {
  target: PlayTarget;
  stageTitleEn: string;
  stageTitleKh: string;
  worldTitle: string;
} {
  const stageResults = progressStore.getAllStageResults();
  for (const world of lessonCurriculum) {
    for (const level of world.levels) {
      for (let sIdx = 0; sIdx < level.stages.length; sIdx++) {
        const stage = level.stages[sIdx];
        if (!stageResults[stage.id]?.passed) {
          return {
            target: { worldId: world.id, levelId: level.id, stageIndex: sIdx },
            stageTitleEn: stage.titleEn,
            stageTitleKh: stage.titleKh,
            worldTitle: world.title,
          };
        }
      }
    }
  }
  const first = lessonCurriculum[0].levels[0].stages[0];
  return {
    target: { worldId: 1, levelId: 1, stageIndex: 0 },
    stageTitleEn: first.titleEn,
    stageTitleKh: first.titleKh,
    worldTitle: lessonCurriculum[0].title,
  };
}

export function WorldMapPage({
  onNavigate,
  onStartStage,
  unlockedBadgesCount,
  totalBadgesCount,
}: WorldMapPageProps) {
  const { locale, t } = useLocale();
  const { demoMode } = useDemoMode();
  const lessonRecords = progressStore.getLessonProgressRecords();
  const stageResults = progressStore.getAllStageResults();

  const worlds = useMemo(
    () => buildAdventureWorlds(lessonRecords),
    [lessonRecords],
  );

  const nextStageInfo = useMemo(() => findNextCurriculumStage(), []);

  const [selectedWorldId, setSelectedWorldId] = useState<number>(
    nextStageInfo.target.worldId,
  );
  const [selectedLessonId, setSelectedLessonId] = useState<AdventureNodeId>(
    nextStageInfo.target.levelId,
  );
  const [missionsOpen, setMissionsOpen] = useState<boolean>(false);

  const dailyState = useMemo(() => progressStore.getDailyMissionsState(), []);
  const todayMissions = useMemo(
    () => getDailyMissionsForDate(dailyState.dateKey),
    [dailyState.dateKey],
  );
  const completedMissionsCount = todayMissions.filter(
    (m) => dailyState.progress[m.id] >= m.target,
  ).length;
  const nextTreasure = useMemo(
    () =>
      CULTURAL_TREASURES.find(
        (tr) => !dailyState.unlockedTreasureIds.includes(tr.id),
      ) ?? null,
    [dailyState.unlockedTreasureIds],
  );

  const selectedWorld =
    worlds.find((w) => w.id === selectedWorldId) ?? worlds[0];
  const worldUnlocked = demoMode || isWorldUnlocked(selectedWorld.id, worlds);
  const lessonStateOf = (world: AdventureWorld, lesson: AdventureLesson) => {
    const base = getLessonState(world, lesson);
    return demoMode && base === 'locked' ? 'unlocked' : base;
  };
  const worldTheme = getWorldVisualTheme(selectedWorld.id);
  const selectedBossArt = getWorldBossArt(selectedWorld.id);

  const selectedLesson: AdventureLesson =
    selectedWorld.lessons.find((l) => l.id === selectedLessonId) ??
    selectedWorld.lessons[0];
  const selectedLessonState = worldUnlocked
    ? lessonStateOf(selectedWorld, selectedLesson)
    : 'locked';

  const curriculumLevel = useMemo(() => {
    const w = lessonCurriculum.find((cw) => cw.id === selectedWorld.id);
    return w?.levels.find((cl) => cl.id === selectedLesson.id) ?? w?.levels[0];
  }, [selectedLesson.id, selectedWorld.id]);

  const totalStars = worlds.reduce((sum, w) => sum + getWorldStars(w), 0);
  const maxStars = 54 * 3; // 162 stars

  // Build smooth SVG path connecting all 9 mapNodeLayout coordinates
  const svgPathD = useMemo(() => {
    return mapNodeLayout
      .map((pt, idx) => (idx === 0 ? `M ${pt.x} ${pt.y}` : `L ${pt.x} ${pt.y}`))
      .join(' ');
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <AppTopNav
        activeView="map"
        onNavigate={onNavigate}
        totalStars={totalStars}
        maxStars={maxStars}
        unlockedBadgesCount={unlockedBadgesCount}
        totalBadgesCount={totalBadgesCount}
      />

      {/* World Selector: 6-column grid (no overflow at 1024px+) */}
      <div className="shrink-0 border-b border-slate-800/80 bg-slate-900/70 px-5 py-2.5">
        <div
          className="grid grid-cols-6 gap-2.5"
          role="tablist"
          aria-label="Cambodia Adventure Worlds"
        >
          {worlds.map((world) => {
            const unlocked = demoMode || isWorldUnlocked(world.id, worlds);
            const complete = isWorldComplete(world);
            const prog = getWorldProgress(world);
            const stars = getWorldStars(world);
            const isSelected = world.id === selectedWorld.id;

            return (
              <button
                key={world.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                data-testid={`world-tab-${world.id}`}
                onClick={() => {
                  setSelectedWorldId(world.id);
                  const currentLesson =
                    world.lessons.find(
                      (l) => lessonStateOf(world, l) === 'current',
                    ) ?? world.lessons[0];
                  setSelectedLessonId(currentLesson.id);
                }}
                className={`flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition ${
                  isSelected
                    ? 'border-amber-400/70 bg-amber-400/15 text-white shadow-md shadow-amber-500/10'
                    : unlocked
                      ? 'border-slate-700/80 bg-slate-950/70 text-slate-200 hover:border-slate-500'
                      : 'border-slate-800/80 bg-slate-950/40 text-slate-500 hover:border-slate-700'
                }`}
              >
                <div
                  className="relative h-9 w-12 shrink-0 overflow-hidden rounded-lg border border-white/15"
                  data-testid={`world-thumb-${world.id}`}
                >
                  <img
                    src={getWorldBackdropUrl(world.id)}
                    alt=""
                    draggable={false}
                    className={`h-full w-full object-cover object-bottom ${
                      unlocked ? '' : 'opacity-40 grayscale'
                    }`}
                  />
                  <div
                    className={`absolute inset-0 flex items-center justify-center bg-slate-950/35 text-xs font-bold ${
                      complete
                        ? 'text-emerald-300'
                        : unlocked
                          ? 'text-amber-200'
                          : 'text-slate-300'
                    }`}
                  >
                  {complete ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : unlocked ? (
                    `W${world.id}`
                  ) : (
                    <Lock className="h-3.5 w-3.5" />
                  )}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold leading-tight">
                    {world.title}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] text-slate-400">
                    <span>
                      {prog.cleared}/{prog.total}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-amber-300">
                      <Star className="h-2.5 w-2.5 fill-amber-400" />
                      {stars}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Illustrated Horizontal Map Area */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          className="relative flex-1 overflow-hidden"
          style={{
            background: `linear-gradient(180deg, ${worldTheme.skyTop} 0%, ${worldTheme.skyMid} 58%, ${worldTheme.groundBottom} 100%)`,
          }}
        >
          <img
            src={getWorldBackdropUrl(selectedWorld.id)}
            alt=""
            aria-hidden="true"
            draggable={false}
            data-testid="world-map-backdrop"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0b0e24]/65 via-[#101432]/40 to-[#090c1e]/80" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(9,12,30,0.65)_100%)]" />

          {/* World Banner Header: title (left) + Continue CTA / lock hint (right) */}
          <div className="absolute top-3 right-5 left-5 z-10 flex items-start justify-between gap-4">
          <div className="pointer-events-none max-w-md rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-2 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">
                World {selectedWorld.id} / 6
              </span>
              <span className="font-khmer text-base font-bold text-white leading-normal">
                {selectedWorld.titleKh}
              </span>
              <span className="text-xs text-slate-300">({selectedWorld.title})</span>
            </div>
            <p className="font-khmer text-xs text-slate-300 leading-normal">
              {selectedWorld.mainLessonKh}
            </p>
          </div>

          <div className="relative flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            {/* Daily Streak Flame Pill */}
            <div
              data-testid="daily-streak-pill"
              title={`Best streak: ${dailyState.bestStreak} days`}
              className="flex items-center gap-1.5 rounded-xl border border-orange-400/50 bg-slate-950/80 px-3 py-2 text-xs font-extrabold text-orange-300 shadow-md backdrop-blur-md"
            >
              <Flame className="h-4 w-4 fill-orange-400 text-orange-400" />
              <span>{dailyState.currentStreak}d</span>
              <span
                className={`text-[10px] font-semibold text-orange-200/80 ${
                  locale === 'km' ? 'font-khmer leading-normal' : ''
                }`}
              >
                {t('dailyStreakLabel')}
              </span>
            </div>

            {/* Collapsible Today's Missions (X/3) Button */}
            <button
              type="button"
              data-testid="daily-missions-toggle"
              aria-expanded={missionsOpen}
              onClick={() => setMissionsOpen((o) => !o)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold shadow-md backdrop-blur-md transition ${
                completedMissionsCount === 3
                  ? 'border-emerald-400/60 bg-emerald-950/80 text-emerald-200'
                  : 'border-amber-400/50 bg-slate-950/80 text-amber-200 hover:border-amber-300'
              }`}
            >
              <span>🎯</span>
              <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                {t('todaysMissions')} ({completedMissionsCount}/3)
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  missionsOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              data-testid="continue-next-stage-btn"
              onClick={() => onStartStage(nextStageInfo.target)}
              className="flex shrink-0 items-center gap-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-4 py-2 text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110"
            >
              <Play className="h-4 w-4 fill-slate-950" />
              <div className="text-left leading-tight">
                <div
                  className={`text-xs font-extrabold uppercase tracking-wide ${
                    locale === 'km' ? 'font-khmer normal-case leading-normal' : ''
                  }`}
                >
                  {t('continueNextStage')}
                </div>
                <div className="text-[11px] font-semibold text-slate-900">
                  W{nextStageInfo.target.worldId} ·{' '}
                  {nextStageInfo.target.levelId === 'boss'
                    ? 'Boss'
                    : `L${nextStageInfo.target.levelId}`}{' '}
                  · S{nextStageInfo.target.stageIndex + 1} ({nextStageInfo.stageTitleEn})
                </div>
              </div>
            </button>
          </div>

          {/* Collapsible Today's Missions Floating Card */}
          {missionsOpen && (
            <div
              data-testid="daily-missions-panel"
              className="w-88 rounded-2xl border border-amber-400/50 bg-[#141730]/95 p-3.5 text-xs text-slate-100 shadow-2xl backdrop-blur-xl"
            >
              <div className="mb-2.5 flex items-center justify-between border-b border-slate-700/70 pb-2">
                <span
                  className={`font-extrabold text-amber-300 ${
                    locale === 'km' ? 'font-khmer leading-normal' : ''
                  }`}
                >
                  {t('todaysMissions')} · {dailyState.dateKey}
                </span>
                <span className="text-[11px] font-bold text-slate-300">
                  {dailyState.unlockedTreasureIds.length} / {CULTURAL_TREASURES.length} 🪷
                </span>
              </div>

              <div className="space-y-2.5">
                {todayMissions.map((mission) => {
                  const val = Math.min(mission.target, dailyState.progress[mission.id] ?? 0);
                  const done = val >= mission.target;
                  const pct = Math.round((val / mission.target) * 100);
                  return (
                    <div
                      key={mission.id}
                      data-testid={`daily-mission-${mission.id}`}
                      className={`rounded-xl border p-2 ${
                        done
                          ? 'border-emerald-400/50 bg-emerald-950/35'
                          : 'border-slate-700/80 bg-slate-950/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-bold ${
                            done ? 'text-emerald-300' : 'text-white'
                          } ${locale === 'km' ? 'font-khmer leading-normal' : ''}`}
                        >
                          {done ? '✓ ' : ''}
                          {locale === 'km' ? mission.titleKh : mission.titleEn}
                        </span>
                        <span className="shrink-0 font-mono text-[11px] font-bold text-amber-300">
                          {val}/{mission.target}
                        </span>
                      </div>
                      <p
                        className={`mt-0.5 text-[11px] text-slate-400 ${
                          locale === 'km' ? 'font-khmer leading-normal' : ''
                        }`}
                      >
                        {locale === 'km' ? mission.descriptionKh : mission.descriptionEn}
                      </p>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            done ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-2.5 py-2 text-[11px]">
                <span className="text-base">
                  {nextTreasure ? nextTreasure.icon : '👑'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-amber-200">
                    {nextTreasure
                      ? `Reward: ${locale === 'km' ? nextTreasure.titleKh : nextTreasure.titleEn}`
                      : 'All 8 Cultural Treasures Collected!'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {!worldUnlocked && (
            <div className="pointer-events-none flex max-w-sm items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-950/80 px-3.5 py-2 text-xs text-rose-200 backdrop-blur-md">
              <Lock className="h-4 w-4 shrink-0" />
              <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                {t('unlockWorldHint')}
              </span>
            </div>
          )}
          </div>
          </div>

          {/* Interactive SVG Cambodia Adventure Map (L1-L8 + Boss + Category Banners) */}
          <svg
            viewBox="310 110 1370 720"
            preserveAspectRatio="xMidYMid meet"
            className="relative z-[1] h-full w-full"
            data-testid="adventure-map-svg"
            aria-label={`World ${selectedWorld.id} ${selectedWorld.title} Adventure Map`}
          >
            <defs>
              <filter id="nodeGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="8" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>


            {/* Winding Glowing Trail connecting L1 -> L8 -> Boss */}
            <path
              d={svgPathD}
              fill="none"
              stroke="rgba(15, 23, 42, 0.7)"
              strokeWidth="22"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={svgPathD}
              fill="none"
              stroke={worldTheme.accent}
              strokeWidth="8"
              strokeDasharray="16 14"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={worldUnlocked ? 0.8 : 0.25}
            />

            {/* Category Banners from adventureWorlds.ts */}
            {categoryBanners.map((banner) => {
              const toneClass =
                BANNER_TONE_CLASSES[banner.tone] ?? BANNER_TONE_CLASSES.gold;
              return (
                <g
                  key={banner.key}
                  transform={`translate(${banner.x}, ${banner.y})`}
                  data-testid={`category-banner-${banner.key}`}
                >
                  <rect
                    x="-76"
                    y="-28"
                    width="152"
                    height="46"
                    rx="14"
                    className={toneClass}
                    strokeWidth="2"
                  />
                  <text
                    x="0"
                    y="-8"
                    textAnchor="middle"
                    className="font-khmer fill-white text-[14px] font-bold"
                  >
                    {banner.title}
                  </text>
                  <text
                    x="0"
                    y="10"
                    textAnchor="middle"
                    className="fill-slate-300 text-[11px] font-semibold"
                  >
                    {banner.subtitle}
                  </text>
                </g>
              );
            })}

            {/* Clickable Level Nodes (L1..L8 + Boss) */}
            {selectedWorld.lessons.map((lesson, idx) => {
              const pos = mapNodeLayout[idx];
              if (!pos) return null;
              const state = worldUnlocked
                ? lessonStateOf(selectedWorld, lesson)
                : 'locked';
              const isSelected = lesson.id === selectedLesson.id;
              const tone = NODE_TONE_COLORS[lesson.color];
              const isBoss = lesson.id === 'boss';
              const radius = isBoss ? 40 : 32;

              // Count passed stages in this level (0..3)
              const cLevel = lessonCurriculum
                .find((w) => w.id === selectedWorld.id)
                ?.levels.find((l) => l.id === lesson.id);
              const passedStagesCount = cLevel
                ? cLevel.stages.filter((s) => stageResults[s.id]?.passed).length
                : 0;

              return (
                <g
                  key={String(lesson.id)}
                  transform={`translate(${pos.x}, ${pos.y})`}
                  onClick={() => setSelectedLessonId(lesson.id)}
                  className="cursor-pointer"
                  data-testid={`map-node-${lesson.id}`}
                  data-state={state}
                >
                  {/* Selection / Current Glow Halo */}
                  {(state === 'current' || isSelected) && (
                    <circle
                      r={radius + 14}
                      fill={state === 'current' ? tone.fill : '#fbbf24'}
                      opacity={state === 'current' ? 0.35 : 0.28}
                      filter="url(#nodeGlow)"
                    />
                  )}

                  {/* Node Outer Ring */}
                  <circle
                    r={radius}
                    fill={state === 'locked' ? '#1e293b' : tone.fill}
                    stroke={
                      isSelected
                        ? '#fef08a'
                        : state === 'locked'
                          ? '#475569'
                          : tone.stroke
                    }
                    strokeWidth={isSelected ? 5 : 3}
                  />

                  {/* Label / Boss Portrait inside Node */}
                  {isBoss && state !== 'locked' ? (
                    <image
                      href={selectedBossArt.image}
                      x={-radius + 5}
                      y={-radius + 5}
                      width={(radius - 5) * 2}
                      height={(radius - 5) * 2}
                      preserveAspectRatio="xMidYMid meet"
                    />
                  ) : (
                    <text
                      x="0"
                      y={isBoss ? 5 : 6}
                      textAnchor="middle"
                      className={`font-bold ${
                        state === 'locked' ? 'fill-slate-400' : 'fill-slate-950'
                      }`}
                      fontSize={isBoss ? 15 : 20}
                    >
                      {state === 'locked' ? '🔒' : isBoss ? '⚔ BOSS' : `L${lesson.id}`}
                    </text>
                  )}

                  {/* 3-Star Badge Row below Node */}
                  <text
                    x="0"
                    y={radius + 20}
                    textAnchor="middle"
                    fontSize="14"
                    fill={lesson.stars > 0 ? '#fbbf24' : '#475569'}
                  >
                    {'★'.repeat(lesson.stars)}
                    {'☆'.repeat(Math.max(0, 3 - lesson.stars))}
                  </text>

                  {/* Stage progress dots (0..3) above Node */}
                  <g transform={`translate(0, ${-radius - 12})`}>
                    {[0, 1, 2].map((dotIdx) => (
                      <circle
                        key={dotIdx}
                        cx={(dotIdx - 1) * 12}
                        cy="0"
                        r="3.8"
                        fill={
                          dotIdx < passedStagesCount ? '#34d399' : 'rgba(148,163,184,0.4)'
                        }
                      />
                    ))}
                  </g>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Bottom Level Inspector Drawer: Objective + Direct Stage 1/2/3 Launch */}
        <section
          className="flex shrink-0 items-center justify-between gap-6 border-t border-slate-800 bg-slate-900/95 px-6 py-3"
          data-testid="level-inspector"
        >
          {/* Selected Level Pedagogy Info */}
          <div className="flex min-w-0 max-w-xl items-center gap-3">
            {selectedLesson.id === 'boss' && (
              <div
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-rose-400/50 bg-slate-950/85 p-1 shadow-lg"
                style={{ boxShadow: `0 0 18px ${selectedBossArt.glow}` }}
                data-testid="map-boss-portrait"
              >
                <img
                  src={selectedBossArt.image}
                  alt={selectedBossArt.name}
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-amber-400/20 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                  {selectedLesson.id === 'boss'
                    ? `World ${selectedWorld.id} Boss`
                    : `Level ${selectedLesson.id}`}
                </span>
                <h2 className="font-khmer truncate text-base font-bold text-white leading-normal">
                  {selectedLesson.labelKh}
                </h2>
                <span className="text-xs text-slate-400">
                  — {selectedLesson.labelEn}
                </span>
              </div>
              <p className="font-khmer mt-0.5 truncate text-xs text-slate-300 leading-normal">
                {selectedLesson.objective}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span
                  className={`text-[11px] font-semibold text-slate-400 ${
                    locale === 'km' ? 'font-khmer leading-normal' : ''
                  }`}
                >
                  {t('focusKeys')}
                </span>
                {selectedLesson.focusKeys.slice(0, 8).map((fk, idx) => (
                  <span
                    key={`${fk}-${idx}`}
                    className="font-khmer rounded bg-slate-800 px-1.5 py-0.5 text-xs font-semibold text-amber-200 leading-none"
                  >
                    {fk}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 3 Stage Launch Cards */}
          <div className="flex shrink-0 items-center gap-2.5">
            {curriculumLevel?.stages.map((stage, sIdx) => {
              const res = stageResults[stage.id];
              const isLocked = selectedLessonState === 'locked';
              const isBoss = selectedLesson.id === 'boss';

              return (
                <button
                  key={stage.id}
                  type="button"
                  disabled={isLocked}
                  data-testid={`launch-stage-${sIdx + 1}`}
                  onClick={() =>
                    onStartStage({
                      worldId: selectedWorld.id,
                      levelId: selectedLesson.id,
                      stageIndex: sIdx,
                    })
                  }
                  className={`flex w-48 flex-col rounded-xl border p-2.5 text-left transition ${
                    isLocked
                      ? 'cursor-not-allowed border-slate-800 bg-slate-950/50 opacity-50'
                      : res?.passed
                        ? 'border-emerald-500/50 bg-emerald-950/30 hover:border-emerald-400'
                        : isBoss
                          ? 'border-rose-400/50 bg-rose-950/30 hover:border-rose-300'
                          : 'border-amber-400/45 bg-slate-950/90 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className={isBoss ? 'text-rose-300' : 'text-amber-300'}>
                      {isBoss ? (
                        <span className="inline-flex items-center gap-1">
                          <Swords className="h-3 w-3" /> Wave {sIdx + 1}
                        </span>
                      ) : (
                        `Stage ${sIdx + 1} · ${stage.kind}`
                      )}
                    </span>
                    {res?.passed ? (
                      <span className="text-amber-300">
                        {'★'.repeat(res.stars)}
                      </span>
                    ) : isLocked ? (
                      <Lock className="h-3 w-3 text-slate-500" />
                    ) : (
                      <Play className="h-3 w-3 text-emerald-400" />
                    )}
                  </div>
                  <div className="font-khmer mt-0.5 truncate text-xs font-semibold text-white leading-normal">
                    {stage.titleKh}
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    {res
                      ? `Best: ${res.cpm} CPM · ${res.accuracy}%`
                      : `Goal: ≥ ${stage.accuracyGoal}% Acc`}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
