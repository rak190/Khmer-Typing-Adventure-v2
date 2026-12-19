import { describe, expect, it } from 'vitest';
import {
  BOSS_STRIKE_DAMAGE,
  BossSwordDuelRenderer,
  calculateSlashDamage,
  clampHp,
  getCritMultiplier,
  PLAYER_MAX_HP,
  WAVE_BOSS_MAX_HP,
  WORLD_BOSS_ELEMENTAL_STYLES,
} from '../BossSwordDuel';
import { soundEngine } from '../../audio/soundEngine';
import { resolveGameModeForStage } from '../gameRegistry';
import type { GameSnapshot } from '../types';
import { LocalStorageProgressStore } from '../../storage/progressStore';

function makeBossSnapshot(overrides?: Partial<GameSnapshot>): GameSnapshot {
  return {
    worldId: 1,
    stageKind: 'boss',
    practiceMode: 'unicode-output',
    waveNumber: 1,
    activeLabel: 'សាលា',
    activeCluster: 'សា',
    upcomingLabels: ['កាក', 'ដាក'],
    upcomingKeyLabels: ['ស', 'ា', 'ល', 'ា'],
    itemIndex: 0,
    totalItems: 10,
    stepIndex: 0,
    totalStepsInItem: 4,
    cpm: 50,
    accuracy: 100,
    combo: 0,
    accuracyGoal: 90,
    ...overrides,
  };
}

describe('BossSwordDuel combat math', () => {
  it('routes boss stages automatically to boss-duel', () => {
    expect(resolveGameModeForStage('boss', 'auto')).toBe('boss-duel');
  });

  it('clamps HP strictly within [0, max] and never yields negative or NaN', () => {
    expect(clampHp(-50, 100)).toBe(0);
    expect(clampHp(NaN, 100)).toBe(0);
    expect(clampHp(Infinity, 100)).toBe(0);
    expect(clampHp(150, 100)).toBe(100);
    expect(clampHp(74.6, 100)).toBe(75);
  });

  it('computes 1.0x / 1.5x (5+ streak) / 2.0x (10+ streak) critical multipliers', () => {
    expect(getCritMultiplier(0)).toBe(1);
    expect(getCritMultiplier(4)).toBe(1);
    expect(getCritMultiplier(5)).toBe(1.5);
    expect(getCritMultiplier(9)).toBe(1.5);
    expect(getCritMultiplier(10)).toBe(2);
    expect(getCritMultiplier(25)).toBe(2);
  });

  it('scales slash damage with critical multiplier and finishes Boss on final item', () => {
    const base = calculateSlashDamage(1000, 10, 2, false, 1000);
    expect(base).toEqual({ damage: 100, critMultiplier: 1 });

    const crit = calculateSlashDamage(1000, 10, 6, false, 1000);
    expect(crit).toEqual({ damage: 150, critMultiplier: 1.5 });

    const superCrit = calculateSlashDamage(1000, 10, 12, false, 1000);
    expect(superCrit).toEqual({ damage: 200, critMultiplier: 2 });

    const finisher = calculateSlashDamage(1000, 10, 1, true, 320);
    expect(finisher.damage).toBe(320);
  });
});

describe('BossSwordDuelRenderer combat loop', () => {
  it('deals critical damage on word completion and knocks out Boss across Wave 1 -> 2 -> 3', () => {
    const duel = new BossSwordDuelRenderer();
    const w1 = makeBossSnapshot({ waveNumber: 1, totalItems: 2 });
    duel.reset(w1);
    expect(duel.getCombatState().bossHp).toBe(WAVE_BOSS_MAX_HP[1]);

    // 10+ streak super crit deals 2x damage -> 1-shot knockout on a 2-item wave
    duel.onEvent(
      {
        type: 'item-complete',
        completedItem: 'សាលា',
        combo: 10,
        itemIndex: 1,
        totalItems: 2,
      },
      w1,
    );
    expect(duel.getCombatState().bossHp).toBe(0);
    expect(duel.getCombatState().bossKnockedOut).toBe(true);

    // Wave 2 resets cleanly with higher Boss HP
    duel.reset(makeBossSnapshot({ waveNumber: 2 }));
    expect(duel.getCombatState().waveNumber).toBe(2);
    expect(duel.getCombatState().bossHp).toBe(WAVE_BOSS_MAX_HP[2]);
    expect(duel.getCombatState().bossKnockedOut).toBe(false);

    // Wave 3 resets cleanly with 2000 Boss HP
    duel.reset(makeBossSnapshot({ waveNumber: 3 }));
    expect(duel.getCombatState().waveNumber).toBe(3);
    expect(duel.getCombatState().bossHp).toBe(WAVE_BOSS_MAX_HP[3]);
  });

  it('triggers Boss strike on 3 consecutive typos and reaches defeat cleanly at 0 HP', () => {
    const duel = new BossSwordDuelRenderer();
    const snap = makeBossSnapshot();
    duel.reset(snap);

    // 2 typos do not strike yet
    duel.onEvent({ type: 'mistake', expectedGlyph: 'ស', actualGlyph: 'ក' }, snap);
    duel.onEvent({ type: 'mistake', expectedGlyph: 'ស', actualGlyph: 'ក' }, snap);
    expect(duel.getCombatState().playerHp).toBe(PLAYER_MAX_HP);
    expect(duel.getCombatState().consecutiveTypos).toBe(2);

    // 3rd consecutive typo triggers Boss strike
    duel.onEvent({ type: 'mistake', expectedGlyph: 'ស', actualGlyph: 'ក' }, snap);
    expect(duel.getCombatState().playerHp).toBe(PLAYER_MAX_HP - BOSS_STRIKE_DAMAGE);
    expect(duel.getCombatState().consecutiveTypos).toBe(0);

    // 4 more strikes (12 typos) knock player to exactly 0 HP (never negative)
    for (let i = 0; i < 12; i++) {
      duel.onEvent({ type: 'mistake', expectedGlyph: 'ស', actualGlyph: 'ក' }, snap);
    }
    expect(duel.getCombatState().playerHp).toBe(0);
    expect(duel.getCombatState().playerDefeated).toBe(true);
  });

  it('triggers Boss strike when Attack Charge timer fills before word finishes', () => {
    const duel = new BossSwordDuelRenderer();
    const snap = makeBossSnapshot({ totalStepsInItem: 4 });
    duel.reset(snap);

    // Timer does not hurt player before first keystroke
    for (let i = 0; i < 200; i++) {
      duel.update(0.1, 1280, 416, snap);
    }
    expect(duel.getCombatState().playerHp).toBe(PLAYER_MAX_HP);

    // Start battle with 1 keystroke, then let timer expire (~8 seconds)
    duel.onEvent(
      { type: 'key-hit', typedGlyph: 'ស', combo: 1, stepIndex: 1, totalStepsInItem: 4 },
      snap,
    );
    for (let i = 0; i < 120; i++) {
      duel.update(0.1, 1280, 416, snap);
    }
    expect(duel.getCombatState().playerHp).toBeLessThan(PLAYER_MAX_HP);
  });
});

describe('ProgressStore Boss Badges & World Unlocking', () => {
  it('awards World Boss Badge and unlocks next World', () => {
    const store = new LocalStorageProgressStore();
    store.clearProgress();
    expect(store.getUnlockedWorldIds()).toEqual([1]);

    store.awardBossBadge({
      worldId: 1,
      bossName: 'Temple Stone Guardian',
      badgeTitle: 'Temple Stone Guardian Vanquisher',
      earnedAt: new Date().toISOString(),
      bestCpm: 65,
      bestAccuracy: 98,
    });

    expect(store.getBossBadges()).toHaveLength(1);
    expect(store.getUnlockedWorldIds()).toEqual([1, 2]);
  });
});

describe('BossSwordDuel Anime RPG VFX, Elemental Attacks, Parry & Shatter', () => {
  it('defines distinct elemental attack styles for all 6 World Bosses', () => {
    expect(Object.keys(WORLD_BOSS_ELEMENTAL_STYLES)).toHaveLength(6);
    const kinds = new Set(
      [1, 2, 3, 4, 5, 6].map((w) => WORLD_BOSS_ELEMENTAL_STYLES[w].kind),
    );
    expect(kinds.size).toBe(6);
  });

  it('handles 3-tier sword skills, boss taunts, Golden Aegis Parry, and 0.8s defeat shatter across all 6 worlds', () => {
    expect(() => soundEngine.playShieldParry()).not.toThrow();
    expect(() => soundEngine.playBossTauntChuckle()).not.toThrow();
    expect(() => soundEngine.playBossShatterVictoryChord()).not.toThrow();

    for (let worldId = 1; worldId <= 6; worldId++) {
      const duel = new BossSwordDuelRenderer();
      const snap = makeBossSnapshot({ worldId, waveNumber: 2, totalItems: 4 });
      duel.reset(snap);

      // Mistake triggers boss taunt + arms parry warning
      duel.onEvent({ type: 'mistake', expectedGlyph: 'ស', actualGlyph: 'ក' }, snap);

      // 3 consecutive clean hits trigger Hero Golden Aegis Shield Parry
      for (let i = 1; i <= 3; i++) {
        duel.onEvent(
          { type: 'key-hit', typedGlyph: 'ស', combo: i, stepIndex: i, totalStepsInItem: 4 },
          snap,
        );
      }

      // Tier 0 Normal, Tier 1 Lotus Cross (5x), Tier 2 Naga Lightning Ultimate (10x+)
      for (const combo of [2, 6, 12]) {
        duel.onEvent(
          {
            type: 'item-complete',
            completedItem: 'សាលា',
            combo,
            itemIndex: 1,
            totalItems: 4,
          },
          makeBossSnapshot({ worldId, combo }),
        );
        for (let f = 0; f < 10; f++) {
          duel.update(1 / 60, 1280, 416, snap);
        }
      }

      // Finishing blow triggers 0.8s golden shatter explosion
      duel.onEvent(
        {
          type: 'item-complete',
          completedItem: 'សាលា',
          combo: 15,
          itemIndex: 4,
          totalItems: 4,
        },
        makeBossSnapshot({ worldId, combo: 15 }),
      );
      expect(duel.getCombatState().bossKnockedOut).toBe(true);
      for (let f = 0; f < 60; f++) {
        duel.update(1 / 60, 1280, 416, snap);
      }
    }
  });
});
