import { describe, expect, it } from 'vitest';
import {
  createMiniGame,
  GAME_MODES,
  resolveGameModeForStage,
} from '../gameRegistry';
import type { GameSnapshot } from '../types';
import { getWorldVisualTheme, WORLD_VISUAL_THEMES } from '../worldThemes';

const sampleSnapshot: GameSnapshot = {
  worldId: 1,
  stageKind: 'warmup',
  practiceMode: 'unicode-output',
  activeLabel: 'សាលា',
  activeCluster: 'សា',
  upcomingLabels: ['កាក', 'ដាក', 'ទឹក'],
  itemIndex: 0,
  totalItems: 8,
  stepIndex: 0,
  totalStepsInItem: 4,
  cpm: 48,
  accuracy: 98,
  combo: 5,
  accuracyGoal: 90,
  speedTargetCpm: 30,
};

describe('gameRegistry', () => {
  it('maps each stage.kind to the designed 2D mini-game by default', () => {
    expect(resolveGameModeForStage('warmup', 'auto')).toBe('lotus-hop');
    expect(resolveGameModeForStage('pattern', 'auto')).toBe('floating-lanterns');
    expect(resolveGameModeForStage('word', 'auto')).toBe('angkor-runner');
    expect(resolveGameModeForStage('phrase', 'auto')).toBe('angkor-runner');
    expect(resolveGameModeForStage('boss', 'auto')).toBe('boss-duel');
    expect(resolveGameModeForStage('sentence', 'auto')).toBe('tuktuk-express');
  });

  it('respects Free Practice game-selector overrides', () => {
    expect(resolveGameModeForStage('warmup', 'tuktuk-express')).toBe('tuktuk-express');
    expect(resolveGameModeForStage('sentence', 'lotus-hop')).toBe('lotus-hop');
  });
});

describe('6 World visual themes', () => {
  it('defines distinct visual palettes for Worlds 1 through 6', () => {
    expect(Object.keys(WORLD_VISUAL_THEMES)).toHaveLength(6);
    const skyTops = new Set(
      [1, 2, 3, 4, 5, 6].map((id) => getWorldVisualTheme(id).skyTop),
    );
    expect(skyTops.size).toBe(6);
  });
});

describe('All 4 2D Mini-Games lifecycle', () => {
  it('resets, dispatches keystroke events, and updates smoothly without throwing', () => {
    for (const meta of GAME_MODES) {
      const game = createMiniGame(meta.id);
      expect(game.id).toBe(meta.id);

      game.reset(sampleSnapshot);
      game.onEvent(
        {
          type: 'key-hit',
          typedGlyph: 'ស',
          combo: 1,
          stepIndex: 1,
          totalStepsInItem: 4,
        },
        sampleSnapshot,
      );
      game.onEvent(
        { type: 'cluster-complete', completedCluster: 'សា', combo: 2 },
        sampleSnapshot,
      );
      game.onEvent(
        { type: 'mistake', expectedGlyph: 'ល', actualGlyph: 'ក' },
        { ...sampleSnapshot, combo: 0 },
      );
      game.onEvent(
        {
          type: 'item-complete',
          completedItem: 'សាលា',
          combo: 4,
          itemIndex: 1,
          totalItems: 8,
        },
        { ...sampleSnapshot, itemIndex: 1 },
      );
      game.onEvent(
        { type: 'stage-complete', cpm: 55, accuracy: 96, stars: 3, passed: true },
        sampleSnapshot,
      );

      // Simulate 10 animation frames at 60fps
      for (let f = 0; f < 10; f++) {
        game.update(1 / 60, 1280, 416, sampleSnapshot);
      }
    }
  });
});
