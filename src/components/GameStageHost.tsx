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
  Hand,
  Keyboard,
  Landmark,
  RotateCcw,
  Settings,
  Star,
  Swords,
  Target,
  Trophy,
  X,
} from 'lucide-react';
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
import { preloadWorldAssets } from '../games/spriteLoader';
import { useLocale } from '../i18n/LocaleContext';
import { useDemoMode } from '../context/DemoModeContext';
import { AudioControl } from './AudioControl';
import { LocaleToggle } from './LocaleToggle';
import { DemoModeToggle } from './DemoModeToggle';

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
  showHands: boolean;
  onToggleShowHands: () => void;
  muted: boolean;
  onToggleMute: () => void;
  onRestart: () => void;
  score: number;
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
      showHands,
      onToggleShowHands,
      muted: _muted,
      onToggleMute: _onToggleMute,
      onRestart,
      score,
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
    const { demoMode } = useDemoMode();
    const [settingsOpen, setSettingsOpen] = useState(false);
    const settingsContainerRef = useRef<HTMLDivElement | null>(null);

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

    // Close Settings popover on outside click or Escape
    useEffect(() => {
      if (!settingsOpen) return;
      const handlePointerDown = (e: MouseEvent) => {
        if (
          settingsContainerRef.current &&
          !settingsContainerRef.current.contains(e.target as Node)
        ) {
          setSettingsOpen(false);
        }
      };
      const handleEsc = (e: KeyboardEvent) => {
        if (e.code === 'Escape') {
          setSettingsOpen(false);
        }
      };
      window.addEventListener('mousedown', handlePointerDown);
      window.addEventListener('keydown', handleEsc);
      return () => {
        window.removeEventListener('mousedown', handlePointerDown);
        window.removeEventListener('keydown', handleEsc);
      };
    }, [settingsOpen]);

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

    // Preload active world illustrated backdrop, hero, and boss sprites
    useEffect(() => {
      preloadWorldAssets(world.id);
    }, [world.id]);

    // Press Enter on Stage Complete modal (Next Stage/Wave) or Boss Defeat modal (Try Again)
    useEffect(() => {
      const canRetryDefeat = isBossDuel && bossCombatState.playerDefeated;
      const canAdvance = stageComplete && hasNextStage && !canRetryDefeat;
      if (!canRetryDefeat && !canAdvance) return;

      const handleEnter = (event: KeyboardEvent) => {
        if (event.code !== 'Enter' || event.repeat) return;
        // Do not hijack Enter if another button (e.g. Replay or Map) has keyboard focus
        const activeEl =
          event.target instanceof HTMLElement ? event.target : document.activeElement;
        if (
          activeEl instanceof HTMLButtonElement &&
          activeEl.dataset.testid !== 'next-stage-button' &&
          activeEl.dataset.testid !== 'boss-try-again-button'
        ) {
          return;
        }
        event.preventDefault();
        if (canRetryDefeat) {
          onRestart();
        } else if (canAdvance) {
          onNextStage();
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
      totalItems > 0 ? Math.min(100, Math.round((completedItems / totalItems) * 100)) : 0;
    const isFieryCombo = snapshot.combo >= 3;
    const isModalActive = stageComplete || (isBossDuel && bossCombatState.playerDefeated);

    return (
      <section
        className={`relative flex h-[49%] w-full flex-col border-b-2 border-amber-400/55 bg-[#11152c] ${
          isModalActive ? 'z-30' : 'z-10'
        }`}
      >
        {/* Sleek Dark-Indigo Game Top Bar */}
        <header className="relative z-30 flex h-[54px] shrink-0 items-center justify-between gap-3 border-b border-amber-400/20 bg-[#11152c]/95 px-4 shadow-md backdrop-blur-md">
          {/* LEFT: Map Back + Sword/Krama Logo + Gold World Pill */}
          <div className="flex min-w-0 items-center gap-2.5">
            {onBackToMap && (
              <button
                type="button"
                data-testid="back-to-map-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onBackToMap();
                }}
                title={t('backToMap')}
                className="flex h-9 shrink-0 items-center gap-1 rounded-xl border border-indigo-400/25 bg-[#191f42] px-2.5 text-xs font-semibold text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className={locale === 'km' ? 'font-khmer leading-normal' : ''}>
                  {t('backToMap')}
                </span>
              </button>
            )}

            {/* Sword + Krama Brand Emblem */}
            <div className="flex shrink-0 items-center gap-2">
              <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400/25 via-rose-500/20 to-indigo-900/60 ring-1 ring-amber-400/50">
                <Swords className="h-5 w-5 text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.6)]" />
                <span
                  className="absolute right-0.5 bottom-0.5 h-2 w-2 rounded-full bg-rose-500 ring-1 ring-amber-200"
                  aria-hidden="true"
                />
              </div>
              <div className="leading-none">
                <div className="text-[11px] font-black tracking-wider text-amber-300 uppercase">
                  KHMER TYPING
                </div>
                <div className="text-[11px] font-extrabold tracking-widest text-amber-200/90 uppercase">
                  ADVENTURE
                </div>
              </div>
            </div>

            {/* Gold-Bordered World Pill */}
            <div
              className="hidden items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-950/30 px-3 py-1.5 shadow-inner xl:flex"
              data-testid="world-badge-pill"
            >
              <Landmark className="h-4 w-4 shrink-0 text-amber-300" />
              <div className="leading-tight">
                {timedSession ? (
                  <>
                    <div className="text-[9px] font-bold tracking-wider text-amber-300 uppercase">
                      TIMED CHALLENGE
                    </div>
                    <div className="max-w-[160px] truncate text-[11px] font-extrabold text-amber-100 uppercase">
                      {timedSession.titleEn}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-[9px] font-bold tracking-wider text-amber-300/90 uppercase">
                      WORLD {world.id} ·{' '}
                      {level.id === 'boss' ? 'BOSS' : `L${level.id}`} S{stageIndex + 1}
                    </div>
                    <div className="max-w-[155px] truncate text-[11px] font-extrabold text-amber-100 uppercase">
                      {world.title}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* CENTER: 3 Clean Pill Badges (CPM, ACCURACY %, Fiery COMBO) + Optional Countdown */}
          <div className="flex items-center gap-2">
            {timedSession && (
              <div
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-extrabold ${
                  timedSession.remainingSeconds <= 10
                    ? 'border-rose-400/70 bg-rose-950/80 text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.45)]'
                    : 'border-amber-400/50 bg-[#191f42] text-amber-200'
                }`}
                data-testid="timed-countdown"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>
                  {String(Math.floor(timedSession.remainingSeconds / 60)).padStart(2, '0')}:
                  {String(timedSession.remainingSeconds % 60).padStart(2, '0')}
                </span>
              </div>
            )}

            {/* CPM Pill */}
            <div className="flex items-center gap-1.5 rounded-full border border-indigo-400/25 bg-[#191f42]/95 px-3.5 py-1.5 shadow-inner">
              <Gauge className="h-3.5 w-3.5 text-sky-400" />
              <span
                className="text-xs font-extrabold tracking-wide text-white"
                data-testid="hud-cpm"
              >
                {snapshot.cpm}
              </span>
              <span className="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
                {t('cpmLabel')}
              </span>
            </div>

            {/* ACCURACY Pill */}
            <div className="flex items-center gap-1.5 rounded-full border border-indigo-400/25 bg-[#191f42]/95 px-3.5 py-1.5 shadow-inner">
              <Target className="h-3.5 w-3.5 text-rose-400" />
              <span
                className="text-xs font-extrabold tracking-wide text-white"
                data-testid="hud-accuracy"
              >
                {snapshot.accuracy}%
              </span>
              <span className="text-[11px] font-semibold tracking-wider text-slate-300 uppercase">
                {t('accuracyLabel')}
              </span>
            </div>

            {/* Fiery Glowing COMBO Pill when combo >= 3 */}
            <div
              className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 transition-all duration-200 ${
                isFieryCombo
                  ? 'border-amber-300 bg-gradient-to-r from-orange-600/85 via-amber-500/85 to-orange-500/85 text-white shadow-[0_0_18px_rgba(249,115,22,0.75)]'
                  : 'border-indigo-400/25 bg-[#191f42]/95 text-slate-200'
              }`}
              data-fiery={isFieryCombo ? 'true' : 'false'}
            >
              <Flame
                className={`h-3.5 w-3.5 ${
                  isFieryCombo ? 'fill-yellow-200 text-yellow-100' : 'text-amber-400/70'
                }`}
              />
              <span
                className="text-xs font-black tracking-wide"
                data-testid="hud-combo"
              >
                {snapshot.combo}x
              </span>
              <span className="text-[11px] font-bold tracking-wider uppercase">
                {t('comboLabel')}
              </span>
            </div>
          </div>

          {/* RIGHT: SCORE Bar Pill + Mute/Audio + Settings (⚙) Popover */}
          <div className="flex shrink-0 items-center gap-2">
            {/* SCORE Bar Pill */}
            <div
              className="flex items-center gap-2 rounded-xl border border-indigo-400/30 bg-[#191f42]/95 px-3 py-1 shadow-inner"
              data-testid="hud-score"
            >
              <Star className="h-4 w-4 shrink-0 fill-amber-400 text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]" />
              <div className="min-w-[84px]">
                <div className="flex items-baseline justify-between gap-1.5 text-[11px] font-extrabold leading-none">
                  <span className="text-slate-300">SCORE:</span>
                  <span className="text-white">{score.toLocaleString()}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-900/90">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-200 transition-all duration-300"
                    style={{ width: `${Math.max(4, progressPct)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Mute Button */}
            <AudioControl compact />

            {/* Settings (⚙) Popover Trigger */}
            <div className="relative" ref={settingsContainerRef}>
              <button
                type="button"
                data-testid="play-settings-btn"
                aria-expanded={settingsOpen}
                aria-label="Play Settings"
                onClick={(e) => {
                  setSettingsOpen((o) => !o);
                  e.currentTarget.blur();
                }}
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                  settingsOpen
                    ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                    : 'border-indigo-400/25 bg-[#191f42] text-slate-200 hover:border-amber-400/60 hover:text-amber-200'
                }`}
              >
                <Settings className="h-4 w-4" />
              </button>

              {/* Settings Popover Panel */}
              <AnimatePresence>
                {settingsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.14 }}
                    data-testid="play-settings-popover"
                    className="absolute top-11 right-0 z-50 w-80 rounded-2xl border border-amber-400/45 bg-[#141833]/98 p-4 text-xs text-slate-100 shadow-2xl backdrop-blur-xl"
                  >
                    <div className="mb-3 flex items-center justify-between border-b border-slate-700/70 pb-2">
                      <span className="text-xs font-extrabold tracking-wider text-amber-300 uppercase">
                        Stage & Keyboard Settings
                      </span>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(false)}
                        className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="space-y-3">
                      {/* Input Mode Toggle */}
                      <div>
                        <div className="mb-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                          Khmer Input Mode
                        </div>
                        <div
                          className="grid grid-cols-2 gap-1 rounded-xl border border-slate-700/80 bg-slate-950/80 p-1"
                          role="group"
                          aria-label="Keyboard Input Mode"
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              onToggleInputMode('virtual-nida');
                              e.currentTarget.blur();
                            }}
                            className={`flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold transition ${
                              inputMode === 'virtual-nida'
                                ? 'bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/50'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            <Keyboard className="h-3.5 w-3.5" />
                            <span>{t('virtualNida')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              onToggleInputMode('native-ime');
                              e.currentTarget.blur();
                            }}
                            className={`rounded-lg py-1.5 font-semibold transition ${
                              inputMode === 'native-ime'
                                ? 'bg-sky-500/25 text-sky-300 ring-1 ring-sky-400/50'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {t('nativeOs')}
                          </button>
                        </div>
                      </div>

                      {/* Show / Hide Hands + Language + Volume Row */}
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          data-testid="toggle-hands-btn"
                          onClick={(e) => {
                            onToggleShowHands();
                            e.currentTarget.blur();
                          }}
                          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-semibold transition ${
                            showHands
                              ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          <Hand className="h-3.5 w-3.5" />
                          <span>{showHands ? 'Hands: ON' : 'Hands: OFF'}</span>
                        </button>
                        <LocaleToggle />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-300">
                          Master Volume
                        </span>
                        <AudioControl />
                      </div>

                      <DemoModeToggle />

                      {/* Game Override Selector */}
                      <div>
                        <label
                          htmlFor="game-mode-select"
                          className="mb-1 flex items-center gap-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
                        >
                          <Gamepad2 className="h-3 w-3 text-amber-300" />
                          <span>2D Mini-Game Override</span>
                        </label>
                        <select
                          id="game-mode-select"
                          name="gameMode"
                          aria-label="Select 2D Mini-Game"
                          value={gameOverride}
                          onChange={(e) => {
                            onSelectGameOverride(e.target.value as GameSelectionMode);
                            e.currentTarget.blur();
                          }}
                          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-amber-200 outline-none focus:border-amber-400"
                        >
                          <option value="auto" className="bg-slate-900 text-slate-100">
                            Auto ({activeGameMeta.titleEn})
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

                      {/* Quick Stage Jump Dropdowns */}
                      {!timedSession && (
                        <div className="space-y-1.5 border-t border-slate-700/70 pt-2.5">
                          <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                            Quick Stage Jump
                          </div>
                          <select
                            id="world-select"
                            name="world"
                            aria-label="Select World"
                            value={world.id}
                            onChange={(e) => {
                              onSelectWorld(Number(e.target.value));
                              e.currentTarget.blur();
                            }}
                            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400"
                          >
                            {worlds.map((w) => {
                              const hasBadge = bossBadgeWorldIds.includes(w.id);
                              const isUnlocked = demoMode || unlockedWorldIds.includes(w.id);
                              return (
                                <option key={w.id} value={w.id}>
                                  W{w.id}: {w.title}
                                  {hasBadge ? ' 🏅' : isUnlocked ? '' : ''}
                                </option>
                              );
                            })}
                          </select>

                          <div className="grid grid-cols-2 gap-1.5">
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
                              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400"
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
                              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400"
                            >
                              {level.stages.map((s, idx) => (
                                <option key={s.id} value={idx}>
                                  S{idx + 1}: {s.titleEn}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}

                      {/* Restart Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          onRestart();
                          setSettingsOpen(false);
                          e.currentTarget.blur();
                        }}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/90 py-2 font-semibold text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t('restart')}</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Unobstructed 60fps 2D Canvas Stage */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <canvas
            ref={canvasRef}
            className="absolute inset-0 h-full w-full"
            data-testid="game-stage-canvas"
            data-game-mode={activeGameMode}
            aria-label={`${activeGameMeta.titleEn} 2D Game Stage`}
          />

          {/* Subtle Non-Intrusive Active Game Pill (Top-Left of Canvas) */}
          <div className="pointer-events-none absolute top-2.5 left-3.5 z-10 flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/55 px-3 py-0.5 text-[11px] text-slate-200 backdrop-blur-sm">
            <span
              className="font-bold text-amber-300"
              data-testid="active-game-badge"
            >
              {activeGameMeta.titleEn}
            </span>
            <span className="text-slate-500">·</span>
            <span className="font-khmer text-slate-200">{stage.titleKh}</span>
            <span className="text-slate-500">·</span>
            <span className="font-semibold text-emerald-300">
              {completedItems}/{totalItems}
            </span>
          </div>

          {/* Dedicated Typing Sword Boss Duel Overlay */}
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

          {/* Crisp Stage Complete Modal for Non-Boss Mini-Games */}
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
                  className="w-full max-w-md rounded-2xl border border-amber-400/50 bg-[#141833]/95 p-5 text-center shadow-2xl"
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

                  <div className="mt-3.5 grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
                      <div className="text-[11px] uppercase tracking-wider text-slate-400">
                        {t('speedLabel')}
                      </div>
                      <div className="text-2xl font-bold text-sky-300">
                        {snapshot.cpm} CPM
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
                      <div className="text-[11px] uppercase tracking-wider text-slate-400">
                        {t('accuracyLabel')}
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
                        <span>{t('backToMap')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onRestart}
                      className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>{t('replay')}</span>
                    </button>
                    {timedSession && onBackToMap ? (
                      <button
                        type="button"
                        onClick={onBackToMap}
                        className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
                      >
                        <ArrowLeft className="h-4 w-4" />
                        <span>{t('backToMap')}</span>
                      </button>
                    ) : hasNextStage ? (
                      <button
                        type="button"
                        onClick={onNextStage}
                        data-testid="next-stage-button"
                        className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
                      >
                        <span>{t('nextStage')}</span>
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
        </div>
      </section>
    );
  },
);
