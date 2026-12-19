import { describe, expect, it } from 'vitest';
import { soundEngine } from '../../audio/soundEngine';
import { buildItemTypingPlan } from '../../engine/khmerSyllableCoach';
import {
  AngkorRunnerGame,
  runnerLabelFontPx,
  runnerPropKindForId,
} from '../AngkorRunnerGame';
import { buildUpcomingKeyLabels, formatKeyStepLabel } from '../keyLabels';
import type { GameSnapshot } from '../types';

function snap(overrides?: Partial<GameSnapshot>): GameSnapshot {
  return {
    worldId: 1,
    stageKind: 'word',
    practiceMode: 'unicode-output',
    activeLabel: 'ត្រា',
    activeCluster: 'ត្រា',
    upcomingLabels: [],
    upcomingKeyLabels: ['ត', '្', 'រ', 'ា', 'ក', 'ា'],
    itemIndex: 0,
    totalItems: 2,
    stepIndex: 0,
    totalStepsInItem: 4,
    cpm: 40,
    accuracy: 100,
    combo: 0,
    accuracyGoal: 90,
    ...overrides,
  };
}

describe('keystroke-synced upcomingKeyLabels', () => {
  it('lists the exact per-keystroke glyphs of the current item (Coeng kept intact)', () => {
    const items = ['ត្រា', 'កា'];
    const plan = buildItemTypingPlan(items[0]);
    const labels = buildUpcomingKeyLabels(items, 0, 0, plan, 'unicode-output', false);
    expect(labels).toEqual(['ត', '្', 'រ', 'ា', 'ក', 'ា']);
    expect(buildUpcomingKeyLabels(items, 0, 2, plan, 'unicode-output', false).slice(0, 2)).toEqual([
      'រ',
      'ា',
    ]);
  });

  it('falls through to later items, loops for custom sessions, and maps Space to ␣', () => {
    const items = ['ក', 'ខ ក'];
    const plan = buildItemTypingPlan(items[0]);
    const labels = buildUpcomingKeyLabels(items, 0, 0, plan, 'unicode-output', false);
    expect(labels).toEqual(['ក', 'ខ', '␣', 'ក']);
    const looped = buildUpcomingKeyLabels(items, 1, 0, buildItemTypingPlan(items[1]), 'unicode-output', true);
    expect(looped.length).toBe(8);
    const spaceStep = buildItemTypingPlan('ក ខ').flatSteps[1].step;
    expect(formatKeyStepLabel(spaceStep)).toBe('␣');
  });
});

describe('AngkorRunnerGame', () => {
  it('cycles ? block, pipe, enemy and sizes label fonts without truncating', () => {
    expect([1, 2, 3, 4].map(runnerPropKindForId)).toEqual([
      'overhead-block',
      'pipe',
      'enemy',
      'overhead-block',
    ]);
    expect(runnerLabelFontPx('ក')).toBe(22);
    expect(runnerLabelFontPx('ក្រុម')).toBeGreaterThanOrEqual(16);
  });

  it('resets cleanly and handles key-hit, mistake, item-complete and stage-complete', () => {
    const game = new AngkorRunnerGame();
    for (let run = 0; run < 2; run++) {
      game.reset(snap());
      for (let i = 0; i < 4; i++) {
        game.onEvent(
          { type: 'key-hit', typedGlyph: 'ក', combo: i + 1, stepIndex: i + 1, totalStepsInItem: 4 },
          snap({ stepIndex: i + 1 }),
        );
        game.update(1 / 60, 1280, 416, snap({ stepIndex: i + 1, itemIndex: 1 }));
      }
      game.onEvent({ type: 'mistake', expectedGlyph: 'ក', actualGlyph: 'ខ' }, snap());
      game.onEvent(
        { type: 'item-complete', completedItem: 'ត្រា', combo: 5, itemIndex: 1, totalItems: 2 },
        snap({ itemIndex: 1 }),
      );
      game.onEvent(
        { type: 'stage-complete', cpm: 50, accuracy: 97, stars: 3, passed: true },
        snap({ itemIndex: 1 }),
      );
      for (let f = 0; f < 120; f++) {
        game.update(1 / 60, 1280, 416, snap({ itemIndex: 1 }));
      }
    }
  });

  it('handles hit-stop, Star Power (combo >= 10), dizzy bonk, fireworks, and Mario SFX safely', () => {
    expect(() => soundEngine.playMarioCoinChime()).not.toThrow();
    expect(() => soundEngine.playEnemyStompPop()).not.toThrow();
    expect(() => soundEngine.playCartoonBonk()).not.toThrow();

    const game = new AngkorRunnerGame();
    const starSnap = snap({ combo: 12 });
    game.reset(starSnap);

    for (let i = 0; i < 12; i++) {
      game.onEvent(
        { type: 'key-hit', typedGlyph: 'ត', combo: 12 + i, stepIndex: i % 4, totalStepsInItem: 4 },
        snap({ combo: 12 + i, stepIndex: i % 4 }),
      );
      for (let f = 0; f < 12; f++) {
        game.update(1 / 60, 1280, 416, snap({ combo: 12 + i, stepIndex: i % 4 }));
      }
    }

    game.onEvent({ type: 'mistake', expectedGlyph: 'ក', actualGlyph: 'ខ' }, snap({ combo: 0 }));
    for (let f = 0; f < 40; f++) {
      game.update(1 / 60, 1280, 416, snap({ combo: 0 }));
    }

    game.onEvent(
      { type: 'stage-complete', cpm: 60, accuracy: 99, stars: 3, passed: true },
      snap({ itemIndex: 1, combo: 15 }),
    );
    for (let f = 0; f < 120; f++) {
      game.update(1 / 60, 1280, 416, snap({ itemIndex: 1, combo: 15 }));
    }
  });
});
