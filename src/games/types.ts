import type { LessonStageKind, StagePracticeMode } from '../data/lessonCurriculum';
export { truncateKhmer } from '../engine/khmerSyllableCoach';

export type GameModeId =
  | 'lotus-hop'
  | 'floating-lanterns'
  | 'angkor-runner'
  | 'tuktuk-express'
  | 'boss-duel';

export type GameSelectionMode = 'auto' | GameModeId;

export type WorldLandmarkType =
  | 'jungle-temple'
  | 'river-ruins'
  | 'sky-pagoda'
  | 'golden-library'
  | 'volcano-spire'
  | 'royal-angkor';

export type WorldVisualTheme = {
  worldId: number;
  name: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  waterTop: string;
  waterBottom: string;
  waterShimmer: string;
  groundTop: string;
  groundBottom: string;
  roadSurface: string;
  roadStripe: string;
  accent: string;
  accentGlow: string;
  secondary: string;
  silhouetteFar: string;
  silhouetteNear: string;
  lanternColors: readonly string[];
  landmarkType: WorldLandmarkType;
};

export type GameSnapshot = {
  worldId: number;
  stageKind: LessonStageKind;
  practiceMode: StagePracticeMode;
  waveNumber?: 1 | 2 | 3;
  activeLabel: string;
  activeCluster: string;
  upcomingLabels: string[];
  /** Exact target glyph for each upcoming keystroke (index 0 = the key to press now). */
  upcomingKeyLabels: string[];
  itemIndex: number;
  totalItems: number;
  stepIndex: number;
  totalStepsInItem: number;
  cpm: number;
  accuracy: number;
  combo: number;
  accuracyGoal: number;
  speedTargetCpm?: number;
};

export type BossCombatHudState = {
  playerHp: number;
  playerMaxHp: number;
  bossHp: number;
  bossMaxHp: number;
  consecutiveTypos: number;
  waveNumber: 1 | 2 | 3;
  critMultiplier: 1 | 1.5 | 2;
  playerDefeated: boolean;
  bossKnockedOut: boolean;
};

export type StruggleKeySummary = {
  glyph: string;
  keyHint: string;
  mistakes: number;
  avgMs: number;
};

export type GameInputEvent =
  | {
      type: 'key-hit';
      typedGlyph: string;
      combo: number;
      stepIndex: number;
      totalStepsInItem: number;
    }
  | {
      type: 'cluster-complete';
      completedCluster: string;
      combo: number;
    }
  | {
      type: 'item-complete';
      completedItem: string;
      combo: number;
      itemIndex: number;
      totalItems: number;
    }
  | {
      type: 'mistake';
      expectedGlyph: string;
      actualGlyph: string;
    }
  | {
      type: 'stage-complete';
      cpm: number;
      accuracy: number;
      stars: number;
      passed: boolean;
    }
  | {
      type: 'stage-reset';
    };

export interface MiniGameRenderer {
  readonly id: GameModeId;
  readonly titleEn: string;
  readonly titleKh: string;
  reset(snapshot: GameSnapshot): void;
  onEvent(event: GameInputEvent, snapshot: GameSnapshot): void;
  update(dt: number, width: number, height: number, snapshot: GameSnapshot): void;
  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    theme: WorldVisualTheme,
    snapshot: GameSnapshot,
  ): void;
}

export type GameStageHandle = {
  dispatch: (event: GameInputEvent, snapshot: GameSnapshot) => void;
};
