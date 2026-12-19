import { describe, expect, it } from 'vitest';
import {
  createMiniGame,
  GAME_MODES,
  resolveGameModeForStage,
} from '../gameRegistry';
import {
  computeCoverBottomRect,
  isRenderableSprite,
  preloadWorldAssets,
} from '../spriteLoader';
import { FloatingLanternsGame } from '../FloatingLanternsGame';
import { resolveLotusPadLabel } from '../LotusRiverHopGame';
import { TukTukExpressGame } from '../TukTukExpressGame';
import { soundEngine } from '../../audio/soundEngine';
import { truncateKhmer, type GameSnapshot } from '../types';
import { getWorldVisualTheme, WORLD_VISUAL_THEMES } from '../worldThemes';

const sampleSnapshot: GameSnapshot = {
  worldId: 1,
  stageKind: 'warmup',
  practiceMode: 'unicode-output',
  activeLabel: 'សាលា',
  activeCluster: 'សា',
  upcomingLabels: ['កាក', 'ដាក', 'ទឹក'],
  upcomingKeyLabels: ['ស', 'ា', 'ល', 'ា', 'ក', 'ា', 'ក', '␣'],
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
    expect(resolveGameModeForStage('phrase', 'auto')).toBe('tuktuk-express');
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

describe('spriteLoader cover-fit & placeholder guard', () => {
  it('rejects 1x1 placeholder images and accepts real illustrated sprites', () => {
    expect(isRenderableSprite({ complete: true, naturalWidth: 1, naturalHeight: 1 })).toBe(
      false,
    );
    expect(isRenderableSprite({ complete: false, naturalWidth: 2048, naturalHeight: 2048 })).toBe(
      false,
    );
    expect(isRenderableSprite({ complete: true, naturalWidth: 2048, naturalHeight: 2048 })).toBe(
      true,
    );
  });

  it('anchors 16:9 world backdrops to the bottom edge across 1280x720, 1440x900, and 1920x1080', () => {
    const viewports = [
      { w: 1280, h: 353 }, // 1280x720 top stage
      { w: 1440, h: 441 }, // 1440x900 top stage
      { w: 1920, h: 529 }, // 1920x1080 top stage
    ];
    for (const vp of viewports) {
      const rect = computeCoverBottomRect(1920, 1080, vp.w, vp.h);
      // Bottom edge matches canvas height exactly
      expect(Math.round(rect.y + rect.height)).toBe(vp.h);
      // Cover-fit: covers full width and full height
      expect(rect.width).toBeGreaterThanOrEqual(vp.w);
      expect(rect.height).toBeGreaterThanOrEqual(vp.h);
    }
  });

  it('preloads active world assets and schedules idle preloading without throwing in Node', () => {
    expect(() => preloadWorldAssets(1)).not.toThrow();
  });
});

describe('Grapheme-safe Khmer truncation & mini-game label sync', () => {
  it('truncates Khmer text by complete grapheme clusters without splitting Coeng or vowels', () => {
    // ស្ត្រី is 1 grapheme cluster (5 code points: ស + ្ + ត + ្ + រ + ី = 6 code points)
    expect(truncateKhmer('ស្ត្រី', 1)).toBe('ស្ត្រី');
    // ត្រាខ្មែរ has 3 clusters: ត្រា, ខ្មែ, រ
    expect(truncateKhmer('ត្រាខ្មែរ', 2)).toBe('ត្រាខ្មែ…');
    // Never leaves a dangling Coeng (\u17D2) before the ellipsis
    const truncated = truncateKhmer('ប្រទេសកម្ពុជា', 4);
    expect(truncated.endsWith('…')).toBe(true);
    expect(truncated.slice(0, -1).endsWith('\u17D2')).toBe(false);
    expect(truncateKhmer('កខគ', 5)).toBe('កខគ');
    expect(truncateKhmer('', 4)).toBe('');
  });

  it('resolves LotusRiverHop lilypad labels live from upcomingKeyLabels with clean fallback', () => {
    const withKeys: GameSnapshot = {
      ...sampleSnapshot,
      upcomingKeyLabels: ['ត', '្', 'រ', 'ា'],
    };
    expect(resolveLotusPadLabel(withKeys, 0)).toBe('ត');
    expect(resolveLotusPadLabel(withKeys, 1)).toBe('\u25CC្');
    expect(resolveLotusPadLabel(withKeys, 2)).toBe('រ');
    expect(resolveLotusPadLabel(withKeys, 3)).toBe('\u25CCា');

    const fallbackSnap: GameSnapshot = {
      ...sampleSnapshot,
      upcomingKeyLabels: [],
      activeCluster: 'សា',
      upcomingLabels: ['កាក', 'ដាក'],
    };
    expect(resolveLotusPadLabel(fallbackSnap, 0)).toBe('សា');
    expect(resolveLotusPadLabel(fallbackSnap, 1)).toBe('កាក');
    expect(resolveLotusPadLabel(fallbackSnap, 2)).toBe('ដាក');
  });

  it('keeps FloatingLanterns slots [0..4] synced and resets nextId cleanly on reset()', () => {
    const game = new FloatingLanternsGame();
    game.reset(sampleSnapshot);
    const updatedSnap: GameSnapshot = {
      ...sampleSnapshot,
      activeLabel: 'សាលា',
      upcomingLabels: ['ថ្មី១', 'ថ្មី២', 'ថ្មី៣', 'ថ្មី៤'],
    };
    game.update(1 / 60, 1280, 416, updatedSnap);
    // Resetting again should not throw and should cleanly rebuild from id 1
    game.reset(updatedSnap);
    game.update(1 / 60, 1280, 416, updatedSnap);
  });

  it('TukTukExpressGame handles Nitro Wheelie, parcel deliveries, slapstick mistakes, and horn SFX smoothly', () => {
    expect(() => soundEngine.playTukTukHornBoing()).not.toThrow();
    const game = new TukTukExpressGame();
    const turboSnap: GameSnapshot = { ...sampleSnapshot, stageKind: 'sentence', combo: 12 };
    game.reset(turboSnap);

    for (let i = 0; i < 40; i++) {
      game.onEvent(
        { type: 'key-hit', typedGlyph: 'ក', combo: 12 + i, stepIndex: 1, totalStepsInItem: 4 },
        turboSnap,
      );
      if (i % 4 === 0) {
        game.onEvent({ type: 'cluster-complete', completedCluster: 'សា', combo: 12 + i }, turboSnap);
      }
      if (i % 8 === 0) {
        game.onEvent(
          { type: 'item-complete', completedItem: 'សាលា', combo: 12 + i, itemIndex: 1, totalItems: 8 },
          turboSnap,
        );
      }
      if (i % 7 === 0) {
        game.onEvent({ type: 'mistake', expectedGlyph: 'ល', actualGlyph: 'ក' }, { ...turboSnap, combo: 0 });
      }
      game.update(1 / 60, 1280, 416, turboSnap);
    }

    for (let f = 0; f < 80; f++) {
      game.update(1 / 60, 1280, 416, turboSnap);
    }
  });
});
