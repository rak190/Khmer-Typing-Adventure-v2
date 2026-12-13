import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  CornerDownLeft,
  Flame,
  Gamepad2,
  Gauge,
  Keyboard,
  RotateCcw,
  Sparkles,
  Star,
  Target,
  Trophy,
} from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { AudioControl } from './AudioControl';
import { LocaleToggle } from './LocaleToggle';
import type {
  CurriculumLevel,
  CurriculumStage,
  CurriculumWorld,
} from '../data/lessonCurriculum';
import type { InputMode } from '../engine/nidaInputEngine';
import {
  BossSwordDuel,
  BossSwordDuelRenderer,
  PLAYER_MAX_HP,
  WAVE_BOSS_MAX_HP,
} from '../games/BossSwordDuel';
import {
  createMiniGame,
  GAME_MODES,
  getGameModeMeta,
  resolveGameModeForStage,
} from '../games/gameRegistry';
import type {
  BossCombatHudState,
  GameInputEvent,
  GameModeId,
  GameSelectionMode,
  GameSnapshot,
  GameStageHandle,
  MiniGameRenderer,
  StruggleKeySummary,
} from '../games/types';
import { getWorldVisualTheme } from '../games/worldThemes';

export type GameStageHostProps = {
  worlds: CurriculumWorld[];
  world: CurriculumWorld;
  level: CurriculumLevel;
  stage: CurriculumStage;
  stageIndex: number;
  onSelectWorld: (worldId: number) => void;
  onSelectLevel: (levelId: CurriculumLevel['id']) => void;
  onSelectStage: (stageIndex: number) => void;
  gameOverride: GameSelectionMode;
  onSelectGameOverride: (mode: GameSelectionMode) => void;
  inputMode: InputMode;
  onToggleInputMode: (mode: InputMode) => void;
  muted: boolean;
  onToggleMute: () => void;
  onRestart: () => void;
  snapshot: GameSnapshot;
  resetNonce: number;
  completedItems: number;
  totalItems: number;
  stageComplete: boolean;
  stagePassed: boolean;
  earnedStars: number;
  hasNextStage: boolean;
  unlockedWorldIds: number[];
  bossBadgeWorldIds: number[];
  struggleKeys: StruggleKeySummary[];
  onBackToMap?: () => void;
  timedSession?: {
    titleEn: string;
    titleKh: string;
    remainingSeconds: number;
    durationSeconds: number;
  } | null;
  onBossDefeated: () => void;
  onBossKnockedOut: () => void;
  onNextStage: () => void;
};

export const GameStageHost = forwardRef<GameStageHandle, GameStageHostProps>(
  function GameStageHost(
    {
      worlds,
      world,
      level,
      stage,
      stageIndex,
      onSelectWorld,
      onSelectLevel,
      onSelectStage,
      gameOverride,
      onSelectGameOverride,
      inputMode,
      onToggleInputMode,
      muted: _muted,
      onToggleMute: _onToggleMute,
      onRestart,
      snapshot,
      resetNonce,
      completedItems,
      totalItems,
      stageComplete,
      stagePassed,
      earnedStars,
      hasNextStage,
      unlockedWorldIds,
      bossBadgeWorldIds,
      struggleKeys,
      onBackToMap,
      timedSession,
      onBossDefeated,
      onBossKnockedOut,
      onNextStage,
    },
    ref,
  ) {
    const { locale, t } = useLocale();
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const activeGameMode: GameModeId = resolveGameModeForStage(
      stage.kind,
      gameOverride,
    );
    const activeGameMeta = getGameModeMeta(activeGameMode);
    const isBossDuel = activeGameMode === 'boss-duel';

    const initialWave = snapshot.waveNumber ?? 1;
    const [bossCombatState, setBossCombatState] = useState<BossCombatHudState>(() => ({
      playerHp: PLAYER_MAX_HP,
      playerMaxHp: PLAYER_MAX_HP,
      bossHp: WAVE_BOSS_MAX_HP[initialWave],
      bossMaxHp: WAVE_BOSS_MAX_HP[initialWave],
      consecutiveTypos: 0,
      waveNumber: initialWave,
      critMultiplier: 1,
      playerDefeated: false,
      bossKnockedOut: false,
    }));

    const onBossDefeatedRef = useRef(onBossDefeated);
    const onBossKnockedOutRef = useRef(onBossKnockedOut);
    onBossDefeatedRef.current = onBossDefeated;
    onBossKnockedOutRef.current = onBossKnockedOut;

    const rendererRef = useRef<MiniGameRenderer | null>(null);
    if (rendererRef.current === null) {
      rendererRef.current = createMiniGame(activeGameMode);
    }
    const activeModeRef = useRef<GameModeId>(activeGameMode);
    const snapshotRef = useRef<GameSnapshot>(snapshot);
    const themeRef = useRef(getWorldVisualTheme(world.id));

    snapshotRef.current = snapshot;
    themeRef.current = getWorldVisualTheme(world.id);

    // Switch or reset mini-game renderer whenever resolved mode, stage, or explicit restart changes
    useEffect(() => {
      if (activeModeRef.current !== activeGameMode || rendererRef.current === null) {
        activeModeRef.current = activeGameMode;
        rendererRef.current = createMiniGame(activeGameMode);
      }

      if (rendererRef.current instanceof BossSwordDuelRenderer) {
        rendererRef.current.setCombatStateListener((nextState) => {
          setBossCombatState(nextState);
          if (nextState.playerDefeated) {
            onBossDefeatedRef.current();
          } else if (nextState.bossKnockedOut) {
            onBossKnockedOutRef.current();
          }
        });
      }

      rendererRef.current.reset(snapshotRef.current);

      const currentRenderer = rendererRef.current;
      return () => {
        if (currentRenderer instanceof BossSwordDuelRenderer) {
          currentRenderer.setCombatStateListener(undefined);
        }
      };
    }, [activeGameMode, stage.id, resetNonce]);

    // Expose synchronous zero-React-render dispatch bridge for <16ms typing latency
    useImperativeHandle(
      ref,
      () => ({
        dispatch(event: GameInputEvent, nextSnapshot: GameSnapshot) {
          snapshotRef.current = nextSnapshot;
          themeRef.current = getWorldVisualTheme(nextSnapshot.worldId);
          rendererRef.current?.onEvent(event, nextSnapshot);
        },
      }),
      [],
    );

    // Press Enter on Stage Complete modal (Next Stage/Wave) or Boss Defeat modal (Try Again)
    useEffect(() => {
      const canRetryDefeat = isBossDuel && bossCombatState.playerDefeated;
      const canAdvance = stageComplete && hasNextStage && !canRetryDefeat;
      if (!canRetryDefeat && !canAdvance) return;

      const handleEnter = (event: KeyboardEvent) => {
        if (event.code === 'Enter' && !event.repeat) {
          event.preventDefault();
          if (canRetryDefeat) {
            onRestart();
          } else if (canAdvance) {
            onNextStage();
          }
        }
      };
      window.addEventListener('keydown', handleEnter);
      return () => window.removeEventListener('keydown', handleEnter);
    }, [
      isBossDuel,
      bossCombatState.playerDefeated,
      stageComplete,
      hasNextStage,
      onRestart,
      onNextStage,
    ]);

    // Decoupled 60fps HTML5 2D Canvas rAF loop
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      let rafId = 0;
      let lastTime = performance.now();

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        canvas.width = Math.max(1, Math.floor(rect.width * dpr));
        canvas.height = Math.max(1, Math.floor(rect.height * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };

      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(canvas);

      const frame = (now: number) => {
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        const renderer = rendererRef.current;
        if (!renderer) return;
        const snap = snapshotRef.current;
        const theme = themeRef.current;

        renderer.update(dt, w, h, snap);
        renderer.render(ctx, w, h, theme, snap);

        rafId = requestAnimationFrame(frame);
      };

      rafId = requestAnimationFrame(frame);
      return () => {
        cancelAnimationFrame(rafId);
        observer.disconnect();
      };
    }, []);

    const progressPct =
      totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

    return (
      <section className="relative flex h-[52%] w-full flex-col overflow-hidden border-b border-slate-800/90 bg-slate-950">
        {/* 60fps Pluggable 2D Canvas */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
          data-testid="game-stage-canvas"
          data-game-mode={activeGameMode}
          aria-label={`${activeGameMeta.titleEn} 2D Game Stage`}
        />

        {/* Top Bar: Back to Map + World/Level/Stage + Free Practice Game Selector + Input Mode + Controls */}
        <header className="relative z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/75 px-3.5 py-2 backdrop-blur-md">
          {/* Left: Back to Map + Brand & Curriculum Selectors */}
          <div className="flex min-w-0 items-center gap-1.5">
            {onBackToMap && (
              <button
                type="button"
                data-testid="back-to-map-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onBackToMap();
                }}
                className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-xs font-semibold text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                  {t('backToMap')}
                </span>
              </button>
            )}

            <div className="flex shrink-0 items-center gap-1.5 rounded-lg bg-amber-400/15 px-2 py-1 text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span className="text-xs font-bold tracking-wide">KTA v2</span>
            </div>

            {timedSession ? (
              <div className="flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-200">
                <span>{timedSession.titleEn}</span>
                <span className="font-khmer text-slate-300">
                  ({timedSession.titleKh})
                </span>
              </div>
            ) : (
              <>
                <select
                  id="world-select"
                  name="world"
                  aria-label="Select World"
                  value={world.id}
                  onChange={(e) => {
                    onSelectWorld(Number(e.target.value));
                    e.currentTarget.blur();
                  }}
                  className="rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-amber-400"
                >
                  {worlds.map((w) => {
                    const hasBadge = bossBadgeWorldIds.includes(w.id);
                    const isUnlocked = unlockedWorldIds.includes(w.id);
                    return (
                      <option key={w.id} value={w.id}>
                        W{w.id}: {w.title}
                        {hasBadge ? ' 🏅' : isUnlocked ? '' : ''}
                      </option>
                    );
                  })}
                </select>

                <select
                  id="level-select"
                  name="level"
                  aria-label="Select Level"
                  value={String(level.id)}
                  onChange={(e) => {
                    const raw = e.target.value;
                    onSelectLevel(raw === 'boss' ? 'boss' : Number(raw));
                    e.currentTarget.blur();
                  }}
                  className="max-w-[180px] rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-amber-400"
                >
                  {world.levels.map((l) => (
                    <option key={String(l.id)} value={String(l.id)}>
                      {l.id === 'boss' ? 'Boss' : `L${l.id}`}: {l.labelEn}
                    </option>
                  ))}
                </select>

                <select
                  id="stage-select"
                  name="stage"
                  aria-label="Select Stage"
                  value={stageIndex}
                  onChange={(e) => {
                    onSelectStage(Number(e.target.value));
                    e.currentTarget.blur();
                  }}
                  className="max-w-[160px] rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 py-1 text-xs font-medium text-slate-100 outline-none focus:border-amber-400"
                >
                  {level.stages.map((s, idx) => (
                    <option key={s.id} value={idx}>
                      S{idx + 1}: {s.titleEn} ({s.kind})
                    </option>
                  ))}
                </select>
              </>
            )}

            {/* Free Practice Mini-Game Selector Override */}
            <div className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 pl-2">
              <Gamepad2 className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <select
                id="game-mode-select"
                name="gameMode"
                aria-label="Select 2D Mini-Game"
                value={gameOverride}
                onChange={(e) => {
                  onSelectGameOverride(e.target.value as GameSelectionMode);
                  e.currentTarget.blur();
                }}
                className="bg-transparent py-1 pr-2 text-xs font-medium text-amber-200 outline-none"
              >
                <option value="auto" className="bg-slate-900 text-slate-100">
                  Game: Auto ({activeGameMeta.titleEn})
                </option>
                {GAME_MODES.map((g) => (
                  <option
                    key={g.id}
                    value={g.id}
                    className="bg-slate-900 text-slate-100"
                  >
                    {g.titleEn} ({g.badge})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Right: Input Mode Toggle + Language Toggle + Persistent Mute/Volume + Restart */}
          <div className="flex shrink-0 items-center gap-1.5">
            <div
              className="inline-flex items-center rounded-lg border border-slate-700/80 bg-slate-900/90 p-0.5 text-xs"
              role="group"
              aria-label="Keyboard Input Mode"
            >
              <button
                type="button"
                onClick={(e) => {
                  onToggleInputMode('virtual-nida');
                  e.currentTarget.blur();
                }}
                className={`flex items-center gap-1 rounded-md px-2 py-1 font-medium transition ${
                  inputMode === 'virtual-nida'
                    ? 'bg-emerald-500/25 text-emerald-300 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                  {t('virtualNida')}
                </span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  onToggleInputMode('native-ime');
                  e.currentTarget.blur();
                }}
                className={`rounded-md px-2 py-1 font-medium transition ${
                  inputMode === 'native-ime'
                    ? 'bg-sky-500/25 text-sky-300 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                  {t('nativeOs')}
                </span>
              </button>
            </div>

            <LocaleToggle />
            <AudioControl compact />

            <button
              type="button"
              onClick={(e) => {
                onRestart();
                e.currentTarget.blur();
              }}
              title={t('restart')}
              className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-2 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                {t('restart')}
              </span>
            </button>
          </div>
        </header>

        {/* HUD Overlay: Active Game + Mission (left) & Live CPM / Accuracy / Combo (right) */}
        <div className="pointer-events-none relative z-10 flex items-start justify-between gap-4 px-5 pt-2.5">
          <div className="max-w-lg rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-1.5 backdrop-blur-sm">
            <div className="flex flex-wrap items-center gap-2 text-xs text-amber-300">
              <span
                className="rounded-md bg-amber-400/20 px-2 py-0.5 text-[11px] font-bold text-amber-200"
                data-testid="active-game-badge"
              >
                {activeGameMeta.titleEn}
              </span>
              <span className="font-khmer font-semibold text-slate-100">
                {world.titleKh}
              </span>
              <span className="text-slate-500">•</span>
              <span className="font-khmer text-slate-200">{stage.titleKh}</span>
            </div>
            <p className="font-khmer mt-0.5 text-xs text-slate-200 leading-relaxed">
              {stage.mission}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {timedSession && (
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 backdrop-blur-sm ${
                  timedSession.remainingSeconds <= 10
                    ? 'border-rose-400/60 bg-rose-950/75 text-rose-200'
                    : 'border-amber-400/40 bg-slate-950/75 text-amber-200'
                }`}
                data-testid="timed-countdown"
              >
                <Clock className="h-4 w-4" />
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Time Left
                  </div>
                  <div className="font-mono text-lg font-bold leading-none">
                    {String(Math.floor(timedSession.remainingSeconds / 60)).padStart(2, '0')}:
                    {String(timedSession.remainingSeconds % 60).padStart(2, '0')}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-1.5 backdrop-blur-sm">
              <Gauge className="h-4 w-4 text-sky-400" />
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  CPM
                </div>
                <div
                  className="text-lg font-bold leading-none text-white"
                  data-testid="hud-cpm"
                >
                  {snapshot.cpm}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-1.5 backdrop-blur-sm">
              <Target className="h-4 w-4 text-emerald-400" />
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {t('accuracyLabel')}
                </div>
                <div
                  className="text-lg font-bold leading-none text-emerald-300"
                  data-testid="hud-accuracy"
                >
                  {snapshot.accuracy}%
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-1.5 backdrop-blur-sm">
              <Flame
                className={`h-4 w-4 ${
                  snapshot.combo >= 5 ? 'text-amber-400' : 'text-slate-400'
                }`}
              />
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  {t('comboLabel')}
                </div>
                <div
                  className="text-lg font-bold leading-none text-amber-300"
                  data-testid="hud-combo"
                >
                  {snapshot.combo}x
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Progress Strip inside Top 52% */}
        <div className="pointer-events-none relative z-10 mt-auto px-5 pb-2.5">
          <div className="mb-1 flex items-center justify-between text-xs text-slate-200 drop-shadow">
            <span>
              Progress: <strong className="text-white">{completedItems}</strong> /{' '}
              {totalItems}
            </span>
            <span>
              Goal: ≥ {stage.accuracyGoal}% Acc
              {stage.speedTargetCpm ? ` · ${stage.speedTargetCpm} CPM` : ''}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950/75 ring-1 ring-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-teal-300 to-amber-300 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Dedicated Typing Sword Boss Duel Overlay (Battle Banner + Boss Victory/Badge + Try Again) */}
        {isBossDuel && (
          <BossSwordDuel
            worldId={world.id}
            worldTitleEn={world.title}
            nextWorldTitleEn={
              worlds.find((w) => w.id === world.id + 1)?.title ?? null
            }
            activeBannerText={snapshot.activeLabel || snapshot.activeCluster}
            combatState={bossCombatState}
            stageComplete={stageComplete}
            stagePassed={stagePassed}
            earnedStars={earnedStars}
            cpm={snapshot.cpm}
            accuracy={snapshot.accuracy}
            hasNextStage={hasNextStage}
            struggleKeys={struggleKeys}
            onRetry={onRestart}
            onNextStage={onNextStage}
          />
        )}

        {/* Crisp Stage Complete Modal for Non-Boss Mini-Games (Enter triggers Next Stage) */}
        <AnimatePresence>
          {!isBossDuel && stageComplete && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm"
            >
              <motion.div
                initial={{ scale: 0.9, y: 14 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.94, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                className="w-full max-w-md rounded-2xl border border-amber-400/45 bg-slate-900/95 p-5 text-center shadow-2xl"
                data-testid="stage-complete-modal"
              >
                <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                  <Trophy className="h-6 w-6" />
                </div>

                <h2 className="font-khmer text-xl font-bold text-amber-300 leading-normal">
                  {stagePassed
                    ? 'អបអរសាទរ! ឆ្លងផុតដំណាក់កាល!'
                    : 'ព្យាយាមម្តងទៀត!'}
                </h2>

                {/* Animated 1-3 Star Rating */}
                <div
                  className="mt-2 flex items-center justify-center gap-2"
                  data-testid="stage-complete-stars"
                  aria-label={`${earnedStars} out of 3 stars`}
                >
                  {[1, 2, 3].map((starNum) => {
                    const earned = starNum <= earnedStars;
                    return (
                      <motion.div
                        key={starNum}
                        initial={{ scale: 0, rotate: -25 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{
                          delay: 0.08 * starNum,
                          type: 'spring',
                          stiffness: 380,
                          damping: 18,
                        }}
                      >
                        <Star
                          className={`h-8 w-8 ${
                            earned
                              ? 'fill-amber-400 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.6)]'
                              : 'text-slate-600'
                          }`}
                        />
                      </motion.div>
                    );
                  })}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">
                      Speed
                    </div>
                    <div className="text-2xl font-bold text-sky-300">
                      {snapshot.cpm} CPM
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">
                      Accuracy
                    </div>
                    <div className="text-2xl font-bold text-emerald-300">
                      {snapshot.accuracy}%
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-center gap-2.5">
                  {onBackToMap && !timedSession && (
                    <button
                      type="button"
                      onClick={onBackToMap}
                      className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Map</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onRestart}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Replay</span>
                  </button>
                  {timedSession && onBackToMap ? (
                    <button
                      type="button"
                      onClick={onBackToMap}
                      className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>Back to Map</span>
                    </button>
                  ) : hasNextStage ? (
                    <button
                      type="button"
                      onClick={onNextStage}
                      data-testid="next-stage-button"
                      className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
                    >
                      <span>Next Stage</span>
                      <span className="inline-flex items-center gap-0.5 rounded bg-slate-950/20 px-1.5 py-0.5 font-mono text-[11px]">
                        Enter
                        <CornerDownLeft className="h-3 w-3" />
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    );
  },
);
