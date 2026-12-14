import { describe, expect, it } from 'vitest';
import {
  buildRandomChallengeItems,
  KHMER_CHALLENGE_PRESETS,
  normalizeCustomKhmerText,
  shuffleItems,
} from '../challengeTexts';
import {
  createDefaultDailyMissionsState,
  CULTURAL_TREASURES,
  ensureDailyMissionsForToday,
  getDailyMissionsForDate,
  getLocalDateKey,
  getPreviousDateKey,
  recordDailyMissionSession,
} from '../dailyMissions';
import { buildItemTypingPlan } from '../../engine/khmerSyllableCoach';
import { LocalStorageProgressStore } from '../../storage/progressStore';

describe('Challenge Arena collections & NiDA compatibility', () => {
  it('contains all 4 original presets plus 4 new categories with 12-15 items each', () => {
    expect(KHMER_CHALLENGE_PRESETS.length).toBeGreaterThanOrEqual(8);
    const categories = new Set(KHMER_CHALLENGE_PRESETS.map((p) => p.category));
    expect(categories).toEqual(
      new Set(['proverb', 'story', 'school', 'daily', 'tech', 'heritage']),
    );
    const difficulties = new Set(KHMER_CHALLENGE_PRESETS.map((p) => p.difficulty));
    expect(difficulties).toEqual(
      new Set(['beginner', 'intermediate', 'advanced', 'expert']),
    );
    for (const id of ['school-life', 'daily-cambodia', 'tech-ict', 'cambodian-heritage']) {
      const preset = KHMER_CHALLENGE_PRESETS.find((p) => p.id === id);
      expect(preset).toBeDefined();
      expect(preset!.items.length).toBeGreaterThanOrEqual(12);
      expect(preset!.items.length).toBeLessThanOrEqual(15);
    }
  });

  it('NiDA Safety: every item in KHMER_CHALLENGE_PRESETS passes normalizeCustomKhmerText and buildItemTypingPlan cleanly', () => {
    for (const preset of KHMER_CHALLENGE_PRESETS) {
      for (const item of preset.items) {
        const normalized = normalizeCustomKhmerText(item);
        expect(normalized, `Dropped chars in ${preset.id}: ${item}`).toEqual([item]);

        const plan = buildItemTypingPlan(item, 'unicode-output');
        expect(plan.flatSteps.length, `Empty plan in ${preset.id}: ${item}`).toBeGreaterThan(0);
        const reconstructed = plan.flatSteps.map((e) => e.step.output).join('');
        expect(reconstructed, `Mismatch in ${preset.id}: ${item}`).toBe(item);
      }
    }
  });

  it('shuffleItems returns a non-mutating permutation and buildRandomChallengeItems filters by difficulty', () => {
    const original = ['ក', 'ខ', 'គ', 'ឃ', 'ង'];
    const snapshot = [...original];
    const shuffled = shuffleItems(original);
    expect(original).toEqual(snapshot);
    expect(shuffled.slice().sort()).toEqual(original.slice().sort());

    const expertMix = buildRandomChallengeItems('expert', 10);
    const expertPool = new Set(
      KHMER_CHALLENGE_PRESETS.filter((p) => p.difficulty === 'expert').flatMap((p) => p.items),
    );
    expect(expertMix.length).toBeLessThanOrEqual(10);
    expect(expertMix.length).toBeGreaterThan(0);
    for (const item of expertMix) {
      expect(expertPool.has(item)).toBe(true);
    }
  });
});

describe('Daily Missions, Daily Streak & Cultural Treasures', () => {
  it('defines 8 unique Cultural Treasures and deterministic 3 Daily Missions per local date', () => {
    expect(CULTURAL_TREASURES).toHaveLength(8);
    expect(new Set(CULTURAL_TREASURES.map((t) => t.id)).size).toBe(8);

    const todayKey = getLocalDateKey(new Date(2026, 11, 14));
    expect(todayKey).toBe('2026-12-14');
    expect(getPreviousDateKey('2026-12-14')).toBe('2026-12-13');

    const m1 = getDailyMissionsForDate('2026-12-14');
    const m2 = getDailyMissionsForDate('2026-12-14');
    expect(m1).toHaveLength(3);
    expect(m1).toEqual(m2);
  });

  it('unlocks next Cultural Treasure and increments Daily Streak across consecutive days', () => {
    let state = createDefaultDailyMissionsState('2026-12-14');

    // Run 1: <92% accuracy should NOT credit accuracy-stages, but credits clean-items
    const r1 = recordDailyMissionSession(
      state,
      { accuracy: 88, itemsCompleted: 8, maxCombo: 6, isChallengeArena: false },
      '2026-12-14',
    );
    expect(r1.nextState.progress['accuracy-stages']).toBe(0);
    expect(r1.nextState.progress['clean-items']).toBe(8);
    expect(r1.unlockedTreasure).toBeNull();

    // Run 2: >=92% accuracy, 15x combo -> credits accuracy & combo & reaches 15 clean-items
    const r2 = recordDailyMissionSession(
      r1.nextState,
      { accuracy: 96, itemsCompleted: 7, maxCombo: 15, isChallengeArena: false },
      '2026-12-14',
    );
    expect(r2.nextState.progress['accuracy-stages']).toBe(1);
    expect(r2.nextState.progress['clean-items']).toBe(15);
    expect(r2.nextState.progress['arena-or-combo']).toBe(1);
    expect(r2.completedAllToday).toBe(false);

    // Run 3: second >=92% accuracy stage completes all 3 missions -> unlocks Treasure #1 & streak 1
    const r3 = recordDailyMissionSession(
      r2.nextState,
      { accuracy: 95, itemsCompleted: 4, maxCombo: 10, isChallengeArena: false },
      '2026-12-14',
    );
    expect(r3.completedAllToday).toBe(true);
    expect(r3.unlockedTreasure?.id).toBe(CULTURAL_TREASURES[0].id);
    expect(r3.nextState.currentStreak).toBe(1);
    expect(r3.nextState.bestStreak).toBe(1);

    // Repeating same day should NOT double-claim treasure or streak
    const r3Repeat = recordDailyMissionSession(
      r3.nextState,
      { accuracy: 100, itemsCompleted: 10, maxCombo: 20, isChallengeArena: true },
      '2026-12-14',
    );
    expect(r3Repeat.unlockedTreasure).toBeNull();
    expect(r3Repeat.nextState.currentStreak).toBe(1);
    expect(r3Repeat.nextState.unlockedTreasureIds).toHaveLength(1);

    // Consecutive next day (2026-12-15) increments streak to 2 & unlocks Treasure #2
    let day2 = recordDailyMissionSession(
      r3Repeat.nextState,
      { accuracy: 94, itemsCompleted: 10, maxCombo: 12, isChallengeArena: false },
      '2026-12-15',
    );
    expect(day2.nextState.currentStreak).toBe(1); // carried over until day 2 missions finish
    day2 = recordDailyMissionSession(
      day2.nextState,
      { accuracy: 95, itemsCompleted: 5, maxCombo: 5, isChallengeArena: true },
      '2026-12-15',
    );
    expect(day2.completedAllToday).toBe(true);
    expect(day2.nextState.currentStreak).toBe(2);
    expect(day2.nextState.bestStreak).toBe(2);
    expect(day2.unlockedTreasure?.id).toBe(CULTURAL_TREASURES[1].id);

    // Skipping a day (2026-12-17) resets currentStreak to 0 while keeping bestStreak & treasures
    const skipped = ensureDailyMissionsForToday(day2.nextState, '2026-12-17');
    expect(skipped.currentStreak).toBe(0);
    expect(skipped.bestStreak).toBe(2);
    expect(skipped.unlockedTreasureIds).toHaveLength(2);
  });

  it('persists daily missions in LocalStorageProgressStore without affecting stage progress', () => {
    const store = new LocalStorageProgressStore();
    store.clearProgress();
    store.saveStageResult({
      worldId: 1,
      levelId: 1,
      stageId: 'w1-l1-s1',
      cpm: 40,
      accuracy: 95,
      stars: 2,
      passed: true,
      completedAt: new Date().toISOString(),
    });

    store.recordDailyMissionActivity(
      { accuracy: 96, itemsCompleted: 10, maxCombo: 12, isChallengeArena: false },
      '2026-12-14',
    );
    const loaded = store.getDailyMissionsState('2026-12-14');
    expect(loaded.progress['accuracy-stages']).toBe(1);
    expect(loaded.progress['clean-items']).toBe(10);
    expect(store.getStageResult('w1-l1-s1')?.passed).toBe(true);
  });
});
