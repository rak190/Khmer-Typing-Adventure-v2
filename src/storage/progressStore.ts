import type { AdventureNodeId } from '../data/adventureWorlds';
import {
  createDefaultDailyMissionsState,
  ensureDailyMissionsForToday,
  getLocalDateKey,
  recordDailyMissionSession,
  type DailyMissionsState,
  type DailyMissionSessionInput,
  type DailyMissionUpdateResult,
} from '../data/dailyMissions';

export type StageCompletionRecord = {
  worldId: number;
  levelId: AdventureNodeId;
  stageId: string;
  cpm: number;
  accuracy: number;
  stars: number;
  passed: boolean;
  completedAt: string;
};

export type LessonProgressRecord = {
  worldId: number;
  lessonId: AdventureNodeId;
  stars: number;
  passed: boolean;
  bestCpm: number;
  bestAccuracy: number;
  updatedAt: string;
};

export type BossBadgeRecord = {
  worldId: number;
  bossName: string;
  badgeTitle: string;
  earnedAt: string;
  bestCpm: number;
  bestAccuracy: number;
};

export interface ProgressStore {
  getStageResult(stageId: string): StageCompletionRecord | null;
  getAllStageResults(): Record<string, StageCompletionRecord>;
  saveStageResult(record: StageCompletionRecord, levelStageIds?: string[]): void;
  getLessonProgressRecords(): LessonProgressRecord[];
  getBossBadges(): BossBadgeRecord[];
  awardBossBadge(badge: BossBadgeRecord): void;
  getUnlockedWorldIds(): number[];
  getDailyMissionsState(todayKey?: string): DailyMissionsState;
  recordDailyMissionActivity(
    input: DailyMissionSessionInput,
    todayKey?: string,
  ): DailyMissionUpdateResult;
  clearProgress(): void;
}

const STAGE_STORAGE_KEY = 'kta_v2_stage_progress';
const LESSON_STORAGE_KEY = 'kta_v2_lesson_progress';
const BADGE_STORAGE_KEY = 'kta_v2_boss_badges';
const DAILY_MISSIONS_STORAGE_KEY = 'kta_v2_daily_missions';

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage unavailable (private mode / SSR / test env)
  }
  return null;
}

/** Ranks whole runs so a stored stage record never mixes CPM/accuracy from different attempts. */
function isBetterRun(a: StageCompletionRecord, b: StageCompletionRecord): boolean {
  if (a.passed !== b.passed) return a.passed;
  if (a.stars !== b.stars) return a.stars > b.stars;
  if (a.accuracy !== b.accuracy) return a.accuracy > b.accuracy;
  return a.cpm > b.cpm;
}

export class LocalStorageProgressStore implements ProgressStore {
  private memoryStages: Record<string, StageCompletionRecord> = {};
  private memoryLessons: LessonProgressRecord[] = [];
  private memoryBadges: BossBadgeRecord[] = [];
  private memoryDailyMissions: DailyMissionsState | null = null;

  getAllStageResults(): Record<string, StageCompletionRecord> {
    const storage = safeGetStorage();
    if (!storage) return { ...this.memoryStages };
    try {
      const raw = storage.getItem(STAGE_STORAGE_KEY);
      if (!raw) return {};
      return JSON.parse(raw) as Record<string, StageCompletionRecord>;
    } catch {
      return {};
    }
  }

  getStageResult(stageId: string): StageCompletionRecord | null {
    const all = this.getAllStageResults();
    return all[stageId] ?? null;
  }

  saveStageResult(record: StageCompletionRecord, levelStageIds?: string[]): void {
    const all = this.getAllStageResults();
    const existing = all[record.stageId];
    const merged: StageCompletionRecord =
      existing && !isBetterRun(record, existing) ? existing : record;

    all[record.stageId] = merged;

    const storage = safeGetStorage();
    if (storage) {
      try {
        storage.setItem(STAGE_STORAGE_KEY, JSON.stringify(all));
      } catch {
        this.memoryStages = all;
      }
    } else {
      this.memoryStages = all;
    }

    // Determine whether the entire level (all stages) is passed
    const levelFullyPassed =
      levelStageIds && levelStageIds.length > 0
        ? levelStageIds.every((sid) => Boolean(all[sid]?.passed))
        : record.passed;

    const levelStageStars =
      levelStageIds && levelStageIds.length > 0
        ? Math.min(
            ...levelStageIds.map((sid) => all[sid]?.stars ?? 0),
          )
        : record.stars;

    // Update aggregated lesson progress record
    const lessons = this.getLessonProgressRecords();
    const idx = lessons.findIndex(
      (l) => l.worldId === record.worldId && l.lessonId === record.levelId,
    );
    const nextLesson: LessonProgressRecord =
      idx >= 0
        ? {
            ...lessons[idx],
            stars: levelFullyPassed
              ? Math.max(lessons[idx].stars, levelStageStars)
              : lessons[idx].stars,
            passed: lessons[idx].passed || levelFullyPassed,
            bestCpm: Math.max(lessons[idx].bestCpm, record.cpm),
            bestAccuracy: Math.max(lessons[idx].bestAccuracy, record.accuracy),
            updatedAt: record.completedAt,
          }
        : {
            worldId: record.worldId,
            lessonId: record.levelId,
            stars: levelFullyPassed ? levelStageStars : 0,
            passed: levelFullyPassed,
            bestCpm: record.cpm,
            bestAccuracy: record.accuracy,
            updatedAt: record.completedAt,
          };

    if (idx >= 0) {
      lessons[idx] = nextLesson;
    } else {
      lessons.push(nextLesson);
    }

    if (storage) {
      try {
        storage.setItem(LESSON_STORAGE_KEY, JSON.stringify(lessons));
      } catch {
        this.memoryLessons = lessons;
      }
    } else {
      this.memoryLessons = lessons;
    }
  }

  getLessonProgressRecords(): LessonProgressRecord[] {
    const storage = safeGetStorage();
    if (!storage) return [...this.memoryLessons];
    try {
      const raw = storage.getItem(LESSON_STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as LessonProgressRecord[];
    } catch {
      return [];
    }
  }

  getBossBadges(): BossBadgeRecord[] {
    const storage = safeGetStorage();
    if (!storage) return [...this.memoryBadges];
    try {
      const raw = storage.getItem(BADGE_STORAGE_KEY);
      if (!raw) return [];
      return JSON.parse(raw) as BossBadgeRecord[];
    } catch {
      return [];
    }
  }

  awardBossBadge(badge: BossBadgeRecord): void {
    const badges = this.getBossBadges();
    const idx = badges.findIndex((b) => b.worldId === badge.worldId);
    const merged: BossBadgeRecord =
      idx >= 0
        ? {
            ...badges[idx],
            bestCpm: Math.max(badges[idx].bestCpm, badge.bestCpm),
            bestAccuracy: Math.max(badges[idx].bestAccuracy, badge.bestAccuracy),
          }
        : badge;

    if (idx >= 0) {
      badges[idx] = merged;
    } else {
      badges.push(merged);
    }

    const storage = safeGetStorage();
    if (storage) {
      try {
        storage.setItem(BADGE_STORAGE_KEY, JSON.stringify(badges));
      } catch {
        this.memoryBadges = badges;
      }
    } else {
      this.memoryBadges = badges;
    }
  }

  getUnlockedWorldIds(): number[] {
    const unlocked = new Set<number>([1]);
    for (const badge of this.getBossBadges()) {
      unlocked.add(badge.worldId);
      if (badge.worldId < 6) {
        unlocked.add(badge.worldId + 1);
      }
    }
    return Array.from(unlocked).sort((a, b) => a - b);
  }

  getDailyMissionsState(todayKey: string = getLocalDateKey()): DailyMissionsState {
    const storage = safeGetStorage();
    let parsed: DailyMissionsState | null = null;
    if (storage) {
      try {
        const raw = storage.getItem(DAILY_MISSIONS_STORAGE_KEY);
        if (raw) {
          parsed = JSON.parse(raw) as DailyMissionsState;
        }
      } catch {
        parsed = null;
      }
    } else {
      parsed = this.memoryDailyMissions;
    }

    const base =
      parsed && typeof parsed.dateKey === 'string' && parsed.progress
        ? parsed
        : createDefaultDailyMissionsState(todayKey);
    const normalized = ensureDailyMissionsForToday(base, todayKey);

    if (normalized !== parsed) {
      this.saveDailyMissionsState(normalized);
    }
    return normalized;
  }

  recordDailyMissionActivity(
    input: DailyMissionSessionInput,
    todayKey: string = getLocalDateKey(),
  ): DailyMissionUpdateResult {
    const current = this.getDailyMissionsState(todayKey);
    const result = recordDailyMissionSession(current, input, todayKey);
    this.saveDailyMissionsState(result.nextState);
    return result;
  }

  private saveDailyMissionsState(state: DailyMissionsState): void {
    const storage = safeGetStorage();
    if (storage) {
      try {
        storage.setItem(DAILY_MISSIONS_STORAGE_KEY, JSON.stringify(state));
      } catch {
        this.memoryDailyMissions = state;
      }
    } else {
      this.memoryDailyMissions = state;
    }
  }

  clearProgress(): void {
    this.memoryStages = {};
    this.memoryLessons = [];
    this.memoryBadges = [];
    this.memoryDailyMissions = null;
    const storage = safeGetStorage();
    if (storage) {
      try {
        storage.removeItem(STAGE_STORAGE_KEY);
        storage.removeItem(LESSON_STORAGE_KEY);
        storage.removeItem(BADGE_STORAGE_KEY);
        storage.removeItem(DAILY_MISSIONS_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  }
}

export const progressStore: ProgressStore = new LocalStorageProgressStore();
