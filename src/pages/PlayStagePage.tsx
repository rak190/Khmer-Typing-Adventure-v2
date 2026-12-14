import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  lessonCurriculum,
  type CurriculumLevel,
  type CurriculumStage,
} from '../data/lessonCurriculum';
import { getWorldBossArt } from '../data/bosses';
import {
  buildItemTypingPlan,
  diagnoseMistake,
  KHMER_COENG,
  type CoachTip,
} from '../engine/khmerSyllableCoach';
import {
  useNidaInputEngine,
  type InputMode,
  type NidaKeyEvent,
} from '../engine/nidaInputEngine';
import { soundEngine } from '../audio/soundEngine';
import { trmAnalytics, type TrmLayer } from '../engine/trmAnalytics';
import { progressStore } from '../storage/progressStore';
import { type CulturalTreasure, type DailyMissionDefinition } from '../data/dailyMissions';
import { useLocale } from '../i18n/LocaleContext';
import type {
  GameSelectionMode,
  GameSnapshot,
  GameStageHandle,
  StruggleKeySummary,
} from '../games/types';
import { buildUpcomingKeyLabels } from '../games/keyLabels';
import { GameStageHost } from '../components/GameStageHost';
import {
  HOME_ROW_CHECK_STORAGE_KEY,
  HomeRowCheckOverlay,
} from '../components/HomeRowCheckOverlay';
import { PromptStrip } from '../components/PromptStrip';
import { NidaKeyboard, type KeyFeedback } from '../components/NidaKeyboard';
import type { PlayTarget } from './WorldMapPage';
import type { CustomTypingSession } from './ReportCardPage';

type StruggleAccumulator = {
  glyph: string;
  keyHint: string;
  mistakes: number;
  totalMs: number;
  hits: number;
};

export type PlayStagePageProps = {
  initialTarget?: PlayTarget;
  customSession?: CustomTypingSession | null;
  onExitToMap?: () => void;
};

export function PlayStagePage({
  initialTarget,
  customSession = null,
  onExitToMap,
}: PlayStagePageProps) {
  const { locale, t } = useLocale();
  const [worldId, setWorldId] = useState<number>(initialTarget?.worldId ?? 1);
  const [levelId, setLevelId] = useState<CurriculumLevel['id']>(
    initialTarget?.levelId ?? 1,
  );
  const [stageIndex, setStageIndex] = useState<number>(
    initialTarget?.stageIndex ?? 0,
  );
  const [gameOverride, setGameOverride] = useState<GameSelectionMode>('auto');
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    customSession?.durationSeconds ?? 0,
  );

  const [inputMode, setInputMode] = useState<InputMode>('virtual-nida');
  const [muted, setMuted] = useState<boolean>(false);
  const [showHands, setShowHands] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('kta_v2_show_hands');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [homeRowChecked, setHomeRowChecked] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(HOME_ROW_CHECK_STORAGE_KEY) === 'true';
    } catch {
      return true;
    }
  });
  const [score, setScore] = useState<number>(0);

  const [itemIndex, setItemIndex] = useState<number>(0);
  const [flatStepIndex, setFlatStepIndex] = useState<number>(0);
  const [pendingMultiPrefix, setPendingMultiPrefix] = useState<string>('');

  const [correctCount, setCorrectCount] = useState<number>(0);
  const [correctKeystrokes, setCorrectKeystrokes] = useState<number>(0);
  const [mistakeCount, setMistakeCount] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [stageComplete, setStageComplete] = useState<boolean>(false);
  const [playerDefeated, setPlayerDefeated] = useState<boolean>(false);
  const [struggleKeys, setStruggleKeys] = useState<StruggleKeySummary[]>([]);
  const [unlockedWorldIds, setUnlockedWorldIds] = useState<number[]>(() =>
    progressStore.getUnlockedWorldIds(),
  );
  const [bossBadgeWorldIds, setBossBadgeWorldIds] = useState<number[]>(() =>
    progressStore.getBossBadges().map((b) => b.worldId),
  );

  const [coachTip, setCoachTip] = useState<CoachTip | null>(null);
  const [lastFeedback, setLastFeedback] = useState<KeyFeedback>(null);
  const [resetNonce, setResetNonce] = useState<number>(0);
  const [dailyToast, setDailyToast] = useState<{
    missions: DailyMissionDefinition[];
    treasure: CulturalTreasure | null;
  } | null>(null);

  const gameStageRef = useRef<GameStageHandle | null>(null);
  const imeInputRef = useRef<HTMLInputElement | null>(null);
  const imeComposingRef = useRef(false);
  const feedbackTimerRef = useRef<number | null>(null);
  const lastKeyTimestampRef = useRef<number | null>(null);
  const struggleMapRef = useRef<Map<string, StruggleAccumulator>>(new Map());
  const completedItemsInRunRef = useRef<number>(0);
  const maxComboInRunRef = useRef<number>(0);
  const stageCompleteRef = useRef<boolean>(false);
  stageCompleteRef.current = stageComplete;
  const correctCountRef = useRef<number>(0);
  correctCountRef.current = correctCount;
  const correctKeystrokesRef = useRef<number>(0);
  correctKeystrokesRef.current = correctKeystrokes;

  const world = useMemo(
    () => lessonCurriculum.find((w) => w.id === worldId) ?? lessonCurriculum[0],
    [worldId],
  );

  const level = useMemo(
    () => world.levels.find((l) => l.id === levelId) ?? world.levels[0],
    [world, levelId],
  );

  const stage: CurriculumStage = useMemo(() => {
    if (customSession) {
      return {
        id: `${customSession.mode}-${customSession.durationSeconds}s`,
        kind: customSession.mode === 'weak-drill' ? 'pattern' : 'sentence',
        titleKh: customSession.titleKh,
        titleEn: customSession.titleEn,
        mission:
          customSession.mode === 'weak-drill'
            ? 'ហាត់គ្រាប់ចុចខ្សោយតាមទិន្នន័យ TRM ក្នុងរយៈពេល ៦០ វិនាទី!'
            : 'វាយអត្ថបទប្រកួតសេរីដោយភាពត្រឹមត្រូវ និងចង្វាក់ស្មើ!',
        skill: 'Timed Khmer speed & accuracy challenge',
        mechanic: 'Timed challenge arena',
        targetCount: customSession.items.length,
        accuracyGoal: 90,
        items: customSession.items,
        practiceMode: 'unicode-output',
      };
    }
    return level.stages[stageIndex] ?? level.stages[0];
  }, [customSession, level, stageIndex]);

  const currentItem = stage.items[itemIndex] ?? stage.items[0] ?? '';

  const typingPlan = useMemo(
    () => buildItemTypingPlan(currentItem, stage.practiceMode ?? 'unicode-output'),
    [currentItem, stage.practiceMode],
  );

  const currentFlatEntry = typingPlan.flatSteps[flatStepIndex] ?? null;
  const expectedStep = currentFlatEntry?.step ?? null;
  const activeClusterObj = currentFlatEntry
    ? typingPlan.clusters[currentFlatEntry.clusterIndex]
    : null;

  // Compute upcoming labels for Lotus pads, Lanterns, Runner blocks, and Tuk-Tuk scrolls
  const upcomingLabels = useMemo(() => {
    const mode = stage.practiceMode ?? 'unicode-output';
    if (mode === 'physical-key') {
      const remainingInItem = typingPlan.clusters
        .slice((currentFlatEntry?.clusterIndex ?? 0) + 1)
        .map((c) => c.cluster);
      const nextItems = stage.items.slice(itemIndex + 1, itemIndex + 4).flatMap((it) =>
        buildItemTypingPlan(it, 'physical-key').clusters.map((c) => c.cluster),
      );
      return [...remainingInItem, ...nextItems].slice(0, 6);
    }

    const nextItems = stage.items.slice(itemIndex + 1, itemIndex + 6);
    if (nextItems.length >= 3) return nextItems;
    const remainingClusters = typingPlan.clusters
      .slice((currentFlatEntry?.clusterIndex ?? 0) + 1)
      .map((c) => c.cluster);
    return [...remainingClusters, ...nextItems].slice(0, 6);
  }, [currentFlatEntry?.clusterIndex, itemIndex, stage.items, stage.practiceMode, typingPlan.clusters]);

  // Exact per-keystroke glyph queue (index 0 = key to press now) for Angkor Runner props
  const upcomingKeyLabels = useMemo(
    () =>
      buildUpcomingKeyLabels(
        stage.items,
        itemIndex,
        flatStepIndex,
        typingPlan,
        stage.practiceMode ?? 'unicode-output',
        Boolean(customSession),
      ),
    [customSession, flatStepIndex, itemIndex, stage.items, stage.practiceMode, typingPlan],
  );

  // Accuracy is strictly per keystroke attempt (1 per valid keystroke, even for 2-codepoint NiDA keys),
  // while CPM uses actual Unicode characters typed (`correctCount`).
  const totalAttempts = correctKeystrokes + mistakeCount;
  const accuracy =
    totalAttempts === 0
      ? 100
      : Math.round((correctKeystrokes / totalAttempts) * 100);

  const elapsedMinutes = startedAt ? Math.max((nowMs - startedAt) / 60000, 1 / 60) : 0;
  const cpm =
    startedAt && correctCount > 0 ? Math.round(correctCount / elapsedMinutes) : 0;

  const stagePassed = accuracy >= stage.accuracyGoal;
  const earnedStars = !stagePassed
    ? 0
    : accuracy >= 98 && (!stage.speedTargetCpm || cpm >= stage.speedTargetCpm)
      ? 3
      : accuracy >= 94
        ? 2
        : 1;

  const activeLabel =
    typingPlan.practiceMode === 'physical-key'
      ? activeClusterObj?.cluster ?? ''
      : currentItem;

  const gameSnapshot: GameSnapshot = useMemo(
    () => ({
      worldId: world.id,
      stageKind: stage.kind,
      practiceMode: stage.practiceMode ?? 'unicode-output',
      waveNumber: (Math.min(3, Math.max(1, stageIndex + 1)) as 1 | 2 | 3),
      activeLabel,
      activeCluster: activeClusterObj?.cluster ?? activeLabel,
      upcomingLabels,
      upcomingKeyLabels,
      itemIndex,
      totalItems: stage.items.length,
      stepIndex: flatStepIndex,
      totalStepsInItem: typingPlan.flatSteps.length,
      cpm,
      accuracy,
      combo,
      accuracyGoal: stage.accuracyGoal,
      speedTargetCpm: stage.speedTargetCpm,
    }),
    [
      accuracy,
      activeClusterObj?.cluster,
      activeLabel,
      combo,
      cpm,
      flatStepIndex,
      itemIndex,
      stage.accuracyGoal,
      stage.items.length,
      stage.kind,
      stage.practiceMode,
      stage.speedTargetCpm,
      stageIndex,
      typingPlan.flatSteps.length,
      upcomingLabels,
      upcomingKeyLabels,
      world.id,
    ],
  );

  const computeTopStruggles = useCallback((): StruggleKeySummary[] => {
    return Array.from(struggleMapRef.current.values())
      .map((entry) => ({
        glyph: entry.glyph,
        keyHint: entry.keyHint,
        mistakes: entry.mistakes,
        avgMs: entry.hits > 0 ? Math.round(entry.totalMs / entry.hits) : 0,
      }))
      .filter((e) => e.mistakes > 0 || e.avgMs >= 900)
      .sort((a, b) => b.mistakes * 2000 + b.avgMs - (a.mistakes * 2000 + a.avgMs))
      .slice(0, 4);
  }, []);

  const resetStageProgress = useCallback(() => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    lastKeyTimestampRef.current = null;
    struggleMapRef.current = new Map();
    completedItemsInRunRef.current = 0;
    maxComboInRunRef.current = 0;
    setDailyToast(null);
    setItemIndex(0);
    setFlatStepIndex(0);
    setPendingMultiPrefix('');
    setCorrectCount(0);
    setCorrectKeystrokes(0);
    correctCountRef.current = 0;
    correctKeystrokesRef.current = 0;
    setMistakeCount(0);
    setCombo(0);
    setScore(0);
    setStartedAt(null);
    setNowMs(Date.now());
    setRemainingSeconds(customSession?.durationSeconds ?? 0);
    setStageComplete(false);
    setPlayerDefeated(false);
    setStruggleKeys([]);
    setCoachTip(null);
    setLastFeedback(null);
    setResetNonce((n) => n + 1);
  }, [customSession?.durationSeconds]);

  const handleSelectWorld = useCallback(
    (nextWorldId: number) => {
      const targetWorld =
        lessonCurriculum.find((w) => w.id === nextWorldId) ?? lessonCurriculum[0];
      setWorldId(targetWorld.id);
      setLevelId(targetWorld.levels[0].id);
      setStageIndex(0);
      resetStageProgress();
    },
    [resetStageProgress],
  );

  const handleSelectLevel = useCallback(
    (nextLevelId: CurriculumLevel['id']) => {
      setLevelId(nextLevelId);
      setStageIndex(0);
      resetStageProgress();
    },
    [resetStageProgress],
  );

  const handleSelectStage = useCallback(
    (nextStageIndex: number) => {
      setStageIndex(nextStageIndex);
      resetStageProgress();
    },
    [resetStageProgress],
  );

  const finalizeStageComplete = useCallback(
    (finalCorrectChars: number, finalCorrectKeystrokes = correctKeystrokesRef.current) => {
      if (stageCompleteRef.current) return;
      stageCompleteRef.current = true;
      setStageComplete(true);

      const isFinalBossWave =
        level.id === 'boss' && stageIndex === level.stages.length - 1;
      if (isFinalBossWave) {
        soundEngine.playVictoryFanfare();
      } else {
        soundEngine.playStageClear();
      }

      const finishedMs = Date.now();
      setNowMs(finishedMs);

      const finalElapsedMin = startedAt
        ? Math.max((finishedMs - startedAt) / 60000, 1 / 60)
        : 1 / 60;
      const finalCpm = Math.round(finalCorrectChars / finalElapsedMin);
      const finalAttempts = finalCorrectKeystrokes + mistakeCount;
      const finalAcc =
        finalAttempts === 0
          ? 100
          : Math.round((finalCorrectKeystrokes / finalAttempts) * 100);
      const passed = finalAcc >= stage.accuracyGoal || level.id === 'boss';
      const stars = !passed
        ? 0
        : finalAcc >= 98 && (!stage.speedTargetCpm || finalCpm >= stage.speedTargetCpm)
          ? 3
          : finalAcc >= 94
            ? 2
            : 1;

      if (!customSession) {
        progressStore.saveStageResult(
          {
            worldId: world.id,
            levelId: level.id,
            stageId: stage.id,
            cpm: finalCpm,
            accuracy: finalAcc,
            stars,
            passed,
            completedAt: new Date(finishedMs).toISOString(),
          },
          level.stages.map((s) => s.id),
        );
      }

      trmAnalytics.recordSession({
        stageId: stage.id,
        label: customSession ? customSession.titleEn : `W${world.id} ${stage.titleEn}`,
        cpm: finalCpm,
        accuracy: finalAcc,
        mode: customSession ? customSession.mode : 'curriculum',
      });

      if (!customSession && isFinalBossWave) {
        const bossArt = getWorldBossArt(world.id);
        progressStore.awardBossBadge({
          worldId: world.id,
          bossName: bossArt.name,
          badgeTitle: `${bossArt.name} Vanquisher`,
          earnedAt: new Date(finishedMs).toISOString(),
          bestCpm: finalCpm,
          bestAccuracy: finalAcc,
        });
        setUnlockedWorldIds(progressStore.getUnlockedWorldIds());
        setBossBadgeWorldIds(progressStore.getBossBadges().map((b) => b.worldId));
      }

      const missionUpdate = progressStore.recordDailyMissionActivity({
        accuracy: finalAcc,
        itemsCompleted: completedItemsInRunRef.current,
        maxCombo: maxComboInRunRef.current,
        isChallengeArena: customSession?.mode === 'arena',
      });
      if (
        missionUpdate.unlockedTreasure ||
        missionUpdate.newlyCompletedMissions.length > 0
      ) {
        setDailyToast({
          missions: missionUpdate.newlyCompletedMissions,
          treasure: missionUpdate.unlockedTreasure,
        });
      }

      return { finalCpm, finalAcc, stars, passed };
    },
    [
      customSession,
      level.id,
      level.stages,
      mistakeCount,
      stage.accuracyGoal,
      stage.id,
      stage.speedTargetCpm,
      stage.titleEn,
      stageIndex,
      startedAt,
      world.id,
    ],
  );

  const handleBossDefeated = useCallback(() => {
    setPlayerDefeated(true);
    setStruggleKeys(computeTopStruggles());
  }, [computeTopStruggles]);

  const handleBossKnockedOut = useCallback(() => {
    finalizeStageComplete(correctCountRef.current, correctKeystrokesRef.current);
  }, [finalizeStageComplete]);

  // Live CPM timer + optional Countdown timer for timed Weak-Key Drill / Challenge Arena
  useEffect(() => {
    if (!startedAt || stageComplete || playerDefeated) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (customSession) {
        const elapsedSec = Math.floor((now - startedAt) / 1000);
        const left = Math.max(0, customSession.durationSeconds - elapsedSec);
        setRemainingSeconds(left);
        if (left <= 0) {
          finalizeStageComplete(correctCountRef.current);
        }
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [startedAt, stageComplete, playerDefeated, customSession, finalizeStageComplete]);

  // Clean up pending key feedback timer on unmount
  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Keep Native IME hidden input focused when Native OS Khmer mode is active
  useEffect(() => {
    if (inputMode === 'native-ime' && !stageComplete) {
      imeInputRef.current?.focus();
    }
  }, [inputMode, stageComplete, itemIndex]);

  const triggerKeyFeedback = useCallback((code: string, ok: boolean) => {
    setLastFeedback({ code, ok, nonce: Date.now() });
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setLastFeedback(null);
    }, 180);
  }, []);

  const advanceStep = useCallback(
    (nextCorrectCount: number, nextCombo: number, typedGlyph: string) => {
      maxComboInRunRef.current = Math.max(maxComboInRunRef.current, nextCombo);
      const nextStepIdx = flatStepIndex + 1;
      const currentClusterIdx = currentFlatEntry?.clusterIndex ?? 0;
      const nextEntry = typingPlan.flatSteps[nextStepIdx];

      const nextSnapBase: GameSnapshot = {
        ...gameSnapshot,
        combo: nextCombo,
        stepIndex: nextStepIdx,
        upcomingKeyLabels: buildUpcomingKeyLabels(
          stage.items,
          itemIndex,
          nextStepIdx,
          typingPlan,
          stage.practiceMode ?? 'unicode-output',
          Boolean(customSession),
        ),
      };

      // Dispatch key-hit synchronously to 2D Canvas (<16ms latency)
      gameStageRef.current?.dispatch(
        {
          type: 'key-hit',
          typedGlyph,
          combo: nextCombo,
          stepIndex: nextStepIdx,
          totalStepsInItem: typingPlan.flatSteps.length,
        },
        nextSnapBase,
      );

      if (nextEntry) {
        setFlatStepIndex(nextStepIdx);
        if (nextCombo === 5 || nextCombo === 10 || nextCombo === 20) {
          soundEngine.playComboPowerUp(nextCombo);
        } else if (nextEntry.clusterIndex !== currentClusterIdx) {
          soundEngine.playLotusHopChime();
          gameStageRef.current?.dispatch(
            {
              type: 'cluster-complete',
              completedCluster: activeClusterObj?.cluster ?? typedGlyph,
              combo: nextCombo,
            },
            nextSnapBase,
          );
        } else {
          soundEngine.playKeyClick(nextCombo);
        }
        return;
      }

      // Finished current item
      completedItemsInRunRef.current += 1;
      const nextItemIdx = customSession
        ? (itemIndex + 1) % stage.items.length
        : itemIndex + 1;
      const completedItemText = currentItem;

      if (customSession || nextItemIdx < stage.items.length) {
        if (nextCombo === 5 || nextCombo === 10 || nextCombo === 20) {
          soundEngine.playComboPowerUp(nextCombo);
        } else {
          soundEngine.playLotusHopChime();
        }
        const nextItemStr = stage.items[nextItemIdx] ?? '';
        const nextPlan = buildItemTypingPlan(
          nextItemStr,
          stage.practiceMode ?? 'unicode-output',
        );
        const nextItemLabel =
          nextPlan.practiceMode === 'physical-key'
            ? nextPlan.clusters[0]?.cluster ?? nextItemStr
            : nextItemStr;

        gameStageRef.current?.dispatch(
          {
            type: 'item-complete',
            completedItem: completedItemText,
            combo: nextCombo,
            itemIndex: nextItemIdx,
            totalItems: stage.items.length,
          },
          {
            ...nextSnapBase,
            itemIndex: nextItemIdx,
            stepIndex: 0,
            totalStepsInItem: nextPlan.flatSteps.length,
            activeLabel: nextItemLabel,
            activeCluster: nextPlan.clusters[0]?.cluster ?? nextItemLabel,
            upcomingKeyLabels: buildUpcomingKeyLabels(
              stage.items,
              nextItemIdx,
              0,
              nextPlan,
              stage.practiceMode ?? 'unicode-output',
              Boolean(customSession),
            ),
          },
        );

        setItemIndex(nextItemIdx);
        setFlatStepIndex(0);
        setPendingMultiPrefix('');
        return;
      }

      // Finished entire stage!
      const result = finalizeStageComplete(nextCorrectCount);
      const finalCpm = result?.finalCpm ?? cpm;
      const finalAcc = result?.finalAcc ?? accuracy;
      const stars = result?.stars ?? earnedStars;
      const passed = result?.passed ?? stagePassed;

      gameStageRef.current?.dispatch(
        {
          type: 'item-complete',
          completedItem: completedItemText,
          combo: nextCombo,
          itemIndex: stage.items.length,
          totalItems: stage.items.length,
        },
        {
          ...nextSnapBase,
          itemIndex: stage.items.length,
          cpm: finalCpm,
          accuracy: finalAcc,
        },
      );

      gameStageRef.current?.dispatch(
        {
          type: 'stage-complete',
          cpm: finalCpm,
          accuracy: finalAcc,
          stars,
          passed,
        },
        {
          ...nextSnapBase,
          itemIndex: stage.items.length,
          cpm: finalCpm,
          accuracy: finalAcc,
        },
      );
    },
    [
      accuracy,
      activeClusterObj?.cluster,
      cpm,
      currentFlatEntry?.clusterIndex,
      currentItem,
      customSession,
      earnedStars,
      finalizeStageComplete,
      flatStepIndex,
      gameSnapshot,
      itemIndex,
      stage.items,
      stage.practiceMode,
      stagePassed,
      typingPlan.flatSteps,
    ],
  );

  const resolveCurrentTrmLayer = useCallback((): {
    layer: TrmLayer;
    glyph: string;
    keyHint: string;
  } => {
    if (!expectedStep) {
      return { layer: 'normal', glyph: '', keyHint: '' };
    }
    const activeCluster = currentFlatEntry
      ? typingPlan.clusters[currentFlatEntry.clusterIndex]
      : null;
    const prevStep =
      activeCluster && currentFlatEntry && currentFlatEntry.stepIndex > 0
        ? activeCluster.steps[currentFlatEntry.stepIndex - 1]
        : null;

    if (prevStep?.output === KHMER_COENG) {
      return {
        layer: 'coeng',
        glyph: `${KHMER_COENG}${expectedStep.output}`,
        keyHint: `J+${expectedStep.displayKeyHint}`,
      };
    }

    const layer: TrmLayer =
      expectedStep.modifier === 'altgr'
        ? 'altgr'
        : expectedStep.modifier === 'shift'
          ? 'shift'
          : 'normal';

    return {
      layer,
      glyph: expectedStep.isPhysicalOnly ? expectedStep.output : expectedStep.displayGlyph,
      keyHint: expectedStep.displayKeyHint,
    };
  }, [currentFlatEntry, expectedStep, typingPlan.clusters]);

  const recordStruggleSample = useCallback(
    (glyph: string, keyHint: string, isMistake: boolean, deltaMs: number) => {
      const mapKey = `${glyph}|${keyHint}`;
      const existing = struggleMapRef.current.get(mapKey) ?? {
        glyph,
        keyHint,
        mistakes: 0,
        totalMs: 0,
        hits: 0,
      };
      if (isMistake) {
        existing.mistakes += 1;
      } else {
        existing.hits += 1;
        existing.totalMs += Math.min(deltaMs, 8000);
      }
      struggleMapRef.current.set(mapKey, existing);

      if (expectedStep) {
        const trmMeta = resolveCurrentTrmLayer();
        trmAnalytics.recordKeystroke({
          code: expectedStep.code,
          layer: trmMeta.layer,
          glyph: trmMeta.glyph,
          keyHint: trmMeta.keyHint,
          latencyMs: deltaMs,
          isError: isMistake,
        });
      }
    },
    [expectedStep, resolveCurrentTrmLayer],
  );

  const handleKeyInput = useCallback(
    (event: NidaKeyEvent) => {
      if (stageComplete || playerDefeated || !expectedStep) return;

      const now = Date.now();
      const deltaMs = lastKeyTimestampRef.current
        ? now - lastKeyTimestampRef.current
        : 400;
      lastKeyTimestampRef.current = now;

      if (!startedAt) {
        setStartedAt(now);
        setNowMs(now);
      }

      // 1. Physical-key practice mode (e.g., World 1 Level 1 Stage 1: KeyF KeyD)
      if (typingPlan.practiceMode === 'physical-key') {
        if (event.code === expectedStep.code) {
          recordStruggleSample(expectedStep.displayGlyph, expectedStep.displayKeyHint, false, deltaMs);
          const nextCorrect = correctCount + 1;
          const nextCorrectKeys = correctKeystrokes + 1;
          correctCountRef.current = nextCorrect;
          correctKeystrokesRef.current = nextCorrectKeys;
          const nextCombo = combo + 1;
          trmAnalytics.recordCombo(nextCombo);
          setCorrectCount(nextCorrect);
          setCorrectKeystrokes(nextCorrectKeys);
          setCombo(nextCombo);
          setScore((s) => s + 25 + Math.min(nextCombo, 20) * 5);
          setCoachTip(null);
          triggerKeyFeedback(event.code, true);
          advanceStep(nextCorrect, nextCombo, expectedStep.displayGlyph);
        } else {
          recordStruggleSample(expectedStep.displayGlyph, expectedStep.displayKeyHint, true, deltaMs);
          setMistakeCount((m) => m + 1);
          setCombo(0);
          soundEngine.playErrorThud();
          triggerKeyFeedback(event.code, false);
          gameStageRef.current?.dispatch(
            {
              type: 'mistake',
              expectedGlyph: expectedStep.displayGlyph,
              actualGlyph: event.value,
            },
            { ...gameSnapshot, combo: 0 },
          );
        }
        return;
      }

      // 2. Unicode-output mode (standard Khmer typing)
      const combinedValue = pendingMultiPrefix + event.value;

      if (combinedValue === expectedStep.output) {
        recordStruggleSample(
          activeClusterObj?.cluster ?? expectedStep.displayGlyph,
          expectedStep.displayKeyHint,
          false,
          deltaMs,
        );
        const charGain = [...expectedStep.output].length;
        const nextCorrect = correctCount + charGain;
        const nextCorrectKeys = correctKeystrokes + 1;
        correctCountRef.current = nextCorrect;
        correctKeystrokesRef.current = nextCorrectKeys;
        const nextCombo = combo + 1;
        trmAnalytics.recordCombo(nextCombo);
        setPendingMultiPrefix('');
        setCorrectCount(nextCorrect);
        setCorrectKeystrokes(nextCorrectKeys);
        setCombo(nextCombo);
        setScore((s) => s + charGain * 30 + Math.min(nextCombo, 20) * 8);
        setCoachTip(null);
        triggerKeyFeedback(event.code, true);
        advanceStep(nextCorrect, nextCombo, expectedStep.displayGlyph);
        return;
      }

      // Allow typing a 2-codepoint NiDA output sequentially (e.g., ា then ំ for ាំ)
      if (
        expectedStep.output.length > 1 &&
        expectedStep.output.startsWith(combinedValue)
      ) {
        setPendingMultiPrefix(combinedValue);
        setCoachTip(null);
        soundEngine.playKeyClick(combo + 1);
        triggerKeyFeedback(event.code, true);
        return;
      }

      // Mistake: log struggle key + notify 2D game synchronously + diagnose Khmer order/modifier error
      recordStruggleSample(
        activeClusterObj?.cluster ?? expectedStep.displayGlyph,
        expectedStep.displayKeyHint,
        true,
        deltaMs,
      );
      setPendingMultiPrefix('');
      setMistakeCount((m) => m + 1);
      setCombo(0);
      soundEngine.playErrorThud();
      triggerKeyFeedback(event.code, false);
      gameStageRef.current?.dispatch(
        {
          type: 'mistake',
          expectedGlyph: expectedStep.displayGlyph,
          actualGlyph: event.value,
        },
        { ...gameSnapshot, combo: 0 },
      );

      if (currentFlatEntry) {
        const activeCluster = typingPlan.clusters[currentFlatEntry.clusterIndex];
        const tip = diagnoseMistake(
          expectedStep,
          event,
          activeCluster?.steps ?? [],
          currentFlatEntry.stepIndex,
        );
        if (tip) {
          setCoachTip(tip);
        }
      }
    },
    [
      activeClusterObj?.cluster,
      advanceStep,
      combo,
      correctCount,
      correctKeystrokes,
      currentFlatEntry,
      expectedStep,
      gameSnapshot,
      pendingMultiPrefix,
      playerDefeated,
      recordStruggleSample,
      stageComplete,
      startedAt,
      triggerKeyFeedback,
      typingPlan.clusters,
      typingPlan.practiceMode,
    ],
  );

  const showHomeRowCheck =
    !customSession && stage.id === 'w1-l1-s1' && !homeRowChecked && !stageComplete;

  const { pressedCodes, modifiers, emitNativeImeText } = useNidaInputEngine({
    mode: inputMode,
    enabled: !stageComplete && !playerDefeated && !showHomeRowCheck,
    expectedChar: expectedStep?.output,
    onKeyInput: handleKeyInput,
  });

  const handleDismissHomeRowCheck = useCallback(() => {
    setHomeRowChecked(true);
  }, []);

  const handleToggleShowHands = useCallback(() => {
    setShowHands((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('kta_v2_show_hands', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    soundEngine.toggleMute();
    setMuted(soundEngine.isMuted());
  }, []);

  const nextStageTarget = useMemo(() => {
    if (stageIndex + 1 < level.stages.length) {
      return { worldId: world.id, levelId: level.id, stageIndex: stageIndex + 1 };
    }
    const levelIdx = world.levels.findIndex((l) => l.id === level.id);
    if (levelIdx >= 0 && levelIdx + 1 < world.levels.length) {
      return {
        worldId: world.id,
        levelId: world.levels[levelIdx + 1].id,
        stageIndex: 0,
      };
    }
    const worldIdx = lessonCurriculum.findIndex((w) => w.id === world.id);
    if (worldIdx >= 0 && worldIdx + 1 < lessonCurriculum.length) {
      const nextWorld = lessonCurriculum[worldIdx + 1];
      return {
        worldId: nextWorld.id,
        levelId: nextWorld.levels[0].id,
        stageIndex: 0,
      };
    }
    return null;
  }, [level.id, level.stages.length, stageIndex, world.id, world.levels]);

  const handleNextStage = useCallback(() => {
    if (!nextStageTarget) return;
    setWorldId(nextStageTarget.worldId);
    setLevelId(nextStageTarget.levelId);
    setStageIndex(nextStageTarget.stageIndex);
    resetStageProgress();
  }, [nextStageTarget, resetStageProgress]);

  return (
    <main
      className="flex h-screen w-screen flex-col overflow-hidden bg-[#12152b] text-slate-100"
      onClick={() => {
        if (inputMode === 'native-ime') {
          imeInputRef.current?.focus();
        }
      }}
    >
      {/* Hidden focused input for Native OS Khmer Keyboard IME mode */}
      {inputMode === 'native-ime' && (
        <input
          ref={imeInputRef}
          data-nida-ime-input="true"
          type="text"
          aria-label="Native OS Khmer Keyboard Input"
          className="sr-only"
          defaultValue=""
          onCompositionStart={() => {
            imeComposingRef.current = true;
          }}
          onChange={(e) => {
            // Skip in-progress composition text; it is committed once in onCompositionEnd.
            if (imeComposingRef.current || (e.nativeEvent as InputEvent).isComposing) return;
            const val = e.currentTarget.value;
            e.currentTarget.value = '';
            if (val) emitNativeImeText(val);
          }}
          onCompositionEnd={(e) => {
            imeComposingRef.current = false;
            const val = e.currentTarget.value;
            e.currentTarget.value = '';
            if (val) emitNativeImeText(val);
          }}
        />
      )}

      {/* TOP 52%: Pluggable 60fps 2D Game Stage Engine + HUD + Enter-Triggered Modal */}
      <GameStageHost
        ref={gameStageRef}
        worlds={lessonCurriculum}
        world={world}
        level={level}
        stage={stage}
        stageIndex={stageIndex}
        onSelectWorld={handleSelectWorld}
        onSelectLevel={handleSelectLevel}
        onSelectStage={handleSelectStage}
        gameOverride={gameOverride}
        onSelectGameOverride={setGameOverride}
        inputMode={inputMode}
        onToggleInputMode={setInputMode}
        showHands={showHands}
        onToggleShowHands={handleToggleShowHands}
        muted={muted}
        onToggleMute={handleToggleMute}
        onRestart={resetStageProgress}
        score={score}
        snapshot={gameSnapshot}
        resetNonce={resetNonce}
        completedItems={stageComplete ? stage.items.length : itemIndex}
        totalItems={stage.items.length}
        stageComplete={stageComplete}
        stagePassed={stagePassed}
        earnedStars={earnedStars}
        hasNextStage={Boolean(nextStageTarget)}
        unlockedWorldIds={unlockedWorldIds}
        bossBadgeWorldIds={bossBadgeWorldIds}
        struggleKeys={struggleKeys}
        onBackToMap={onExitToMap}
        timedSession={
          customSession
            ? {
                titleEn: customSession.titleEn,
                titleKh: customSession.titleKh,
                remainingSeconds,
                durationSeconds: customSession.durationSeconds,
              }
            : null
        }
        onBossDefeated={handleBossDefeated}
        onBossKnockedOut={handleBossKnockedOut}
        onNextStage={handleNextStage}
      />

      {/* LOWER DARK-INDIGO DECK: Floating Gold-Bordered Coach Card + Pastel NiDA Keyboard & Foreground Hands */}
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-between bg-gradient-to-b from-[#131730] to-[#0d1024]">
        <PromptStrip
          plan={typingPlan}
          activeFlatIndex={flatStepIndex}
          coachTip={coachTip}
          stageHint={stage.hint}
        />

        <NidaKeyboard
          expectedStep={stageComplete ? null : expectedStep}
          pressedCodes={pressedCodes}
          modifiers={modifiers}
          lastFeedback={lastFeedback}
          showHands={showHands}
        />
      </div>

      {/* Subtle Toast when a Daily Mission completes or a Cultural Treasure unlocks */}
      {dailyToast && (
        <div
          data-testid="daily-mission-toast"
          className="pointer-events-auto fixed top-14 right-5 z-50 flex max-w-sm items-start gap-3 rounded-2xl border border-amber-400/70 bg-[#141730]/95 px-4 py-3 text-xs text-slate-100 shadow-2xl backdrop-blur-md"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-lg">
            {dailyToast.treasure ? dailyToast.treasure.icon : '🎯'}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-bold text-amber-300">
              {dailyToast.treasure
                ? t('treasureUnlockedToast')
                : t('missionCompleteToast')}
            </div>
            {dailyToast.treasure ? (
              <div className="font-khmer mt-0.5 font-semibold text-white leading-normal">
                {locale === 'km'
                  ? dailyToast.treasure.titleKh
                  : `${dailyToast.treasure.titleEn} (${dailyToast.treasure.titleKh})`}
              </div>
            ) : (
              <div className="font-khmer mt-0.5 text-slate-200 leading-normal">
                {dailyToast.missions
                  .map((m) => (locale === 'km' ? m.titleKh : m.titleEn))
                  .join(' · ')}
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setDailyToast(null)}
            className="text-slate-400 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* First-Time Home-Row F/J Tactile Bump Check on World 1 Level 1 Stage 1 */}
      {showHomeRowCheck && (
        <HomeRowCheckOverlay
          onComplete={handleDismissHomeRowCheck}
          onSkip={handleDismissHomeRowCheck}
        />
      )}
    </main>
  );
}
