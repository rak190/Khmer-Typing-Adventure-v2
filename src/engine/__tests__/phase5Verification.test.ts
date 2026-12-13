import { describe, expect, it } from 'vitest';
import { SynthesizedSoundEngine } from '../../audio/soundEngine';
import {
  buildAdventureWorlds,
  isWorldUnlocked,
} from '../../data/adventureWorlds';
import { lessonCurriculum } from '../../data/lessonCurriculum';
import { TRANSLATIONS } from '../../i18n/LocaleContext';
import { LocalStorageProgressStore } from '../../storage/progressStore';
import {
  buildItemTypingPlan,
  decomposeClusterToSteps,
  diagnoseMistake,
} from '../khmerSyllableCoach';
import { KHMER_ZWSP, resolveVirtualNidaKey } from '../nidaInputEngine';
import { getTopWeakKeys, TrmAnalyticsStore } from '../trmAnalytics';

function mockKey(
  code: string,
  opts?: {
    shiftKey?: boolean;
    ctrlKey?: boolean;
    altKey?: boolean;
    altGraph?: boolean;
  },
) {
  return {
    code,
    shiftKey: Boolean(opts?.shiftKey),
    ctrlKey: Boolean(opts?.ctrlKey),
    altKey: Boolean(opts?.altKey),
    metaKey: false,
    getModifierState: (k: string) => k === 'AltGraph' && Boolean(opts?.altGraph),
  };
}

describe('Phase 5 Verification — Curriculum Integrity', () => {
  it('loads all 6 worlds, 54 levels, and 162 stages cleanly with 100% NiDA coverage', () => {
    expect(lessonCurriculum).toHaveLength(6);

    let levelCount = 0;
    let stageCount = 0;
    let totalItems = 0;

    for (const world of lessonCurriculum) {
      expect(world.levels).toHaveLength(9); // L1..L8 + Boss
      for (const level of world.levels) {
        levelCount += 1;
        expect(level.stages).toHaveLength(3);
        for (const stage of level.stages) {
          stageCount += 1;
          expect(stage.items.length).toBeGreaterThan(0);
          for (const item of stage.items) {
            totalItems += 1;
            const plan = buildItemTypingPlan(
              item,
              stage.practiceMode ?? 'unicode-output',
            );
            expect(plan.flatSteps.length).toBeGreaterThan(0);
            if ((stage.practiceMode ?? 'unicode-output') === 'unicode-output') {
              const reconstructed = plan.flatSteps
                .map((f) => f.step.output)
                .join('');
              expect(reconstructed).toBe(item);
            }
          }
        }
      }
    }

    expect(levelCount).toBe(54);
    expect(stageCount).toBe(162);
    expect(totalItems).toBeGreaterThan(1000);
  });
});

describe('Phase 5 Verification — Virtual NiDA Mapping (Normal, L/R Shift, AltGr, Coeng)', () => {
  it('maps Normal, Left/Right Shift, AltGr, Space/ZWSP, and Coeng sequences accurately', () => {
    // Normal
    expect(resolveVirtualNidaKey(mockKey('KeyK'))?.value).toBe('ក');
    // Right Shift for left-hand key (F -> ធ)
    const rightShiftF = resolveVirtualNidaKey(
      mockKey('KeyF', { shiftKey: true }),
      { shiftSide: 'right' },
    );
    expect(rightShiftF?.value).toBe('ធ');
    expect(rightShiftF?.shiftSide).toBe('right');

    // Left Shift for right-hand key (K -> គ)
    const leftShiftK = resolveVirtualNidaKey(
      mockKey('KeyK', { shiftKey: true }),
      { shiftSide: 'left' },
    );
    expect(leftShiftK?.value).toBe('គ');
    expect(leftShiftK?.shiftSide).toBe('left');

    // AltGr via AltRight held, AltGraph state, and Windows Ctrl+Alt
    expect(
      resolveVirtualNidaKey(mockKey('Semicolon'), { altRightHeld: true })?.value,
    ).toBe('ៗ');
    expect(
      resolveVirtualNidaKey(mockKey('KeyE', { altGraph: true }))?.value,
    ).toBe('ឯ');
    expect(
      resolveVirtualNidaKey(mockKey('KeyO', { ctrlKey: true, altKey: true }))?.value,
    ).toBe('ឱ');

    // Space (ZWSP) vs Shift+Space
    expect(
      resolveVirtualNidaKey(mockKey('Space'), { expectedChar: KHMER_ZWSP })?.value,
    ).toBe(KHMER_ZWSP);
    expect(
      resolveVirtualNidaKey(mockKey('Space', { shiftKey: true }), {
        expectedChar: KHMER_ZWSP,
      })?.value,
    ).toBe(' ');

    // Coeng (KeyJ + consonant) for ត្រា and multi-subscript ស្ត្រី
    expect(decomposeClusterToSteps('ត្រា').map((s) => s.code)).toEqual([
      'KeyT',
      'KeyJ',
      'KeyR',
      'KeyA',
    ]);
    expect(decomposeClusterToSteps('ស្ត្រី').map((s) => s.code)).toEqual([
      'KeyS',
      'KeyJ',
      'KeyT',
      'KeyJ',
      'KeyR',
      'KeyI',
    ]);
  });

  it('flags wrong-order visual-left vowel (េ + ក when target is កេ)', () => {
    const plan = buildItemTypingPlan('កេ', 'unicode-output');
    const expectedConsonant = plan.flatSteps[0].step; // ក
    const pressedVowelFirst = resolveVirtualNidaKey(mockKey('KeyE'))!; // េ

    const tip = diagnoseMistake(
      expectedConsonant,
      pressedVowelFirst,
      plan.clusters[0].steps,
      0,
    );
    expect(tip).not.toBeNull();
    expect(tip?.kind).toBe('visual-left-vowel');
    expect(tip?.khmer).toContain('េ');
    expect(tip?.english).toContain('consonant first');
  });
});

describe('Phase 5 Verification — TRM Ranking, World Unlock, Audio & i18n Parity', () => {
  it('ranks weakest keys accurately and unlocks World 2 on 8 levels + Boss', () => {
    const trm = new TrmAnalyticsStore();
    trm.clear();
    trm.recordKeystroke({
      code: 'KeyA',
      layer: 'normal',
      glyph: 'ា',
      keyHint: 'A',
      latencyMs: 240,
      isError: false,
    });
    trm.recordKeystroke({
      code: 'KeyJ',
      layer: 'normal',
      glyph: '្',
      keyHint: 'J',
      latencyMs: 1450,
      isError: true,
    });
    const topWeak = getTopWeakKeys(trm.load(), 5);
    expect(topWeak[0].code).toBe('KeyJ');

    const store = new LocalStorageProgressStore();
    store.clearProgress();
    for (let l = 1; l <= 8; l++) {
      store.saveStageResult({
        worldId: 1,
        levelId: l,
        stageId: `w1-l${l}-s3`,
        cpm: 50,
        accuracy: 96,
        stars: 3,
        passed: true,
        completedAt: new Date().toISOString(),
      });
    }
    expect(isWorldUnlocked(2, buildAdventureWorlds(store.getLessonProgressRecords()))).toBe(
      false,
    );
    store.saveStageResult({
      worldId: 1,
      levelId: 'boss',
      stageId: 'w1-boss-s3',
      cpm: 58,
      accuracy: 97,
      stars: 3,
      passed: true,
      completedAt: new Date().toISOString(),
    });
    expect(isWorldUnlocked(2, buildAdventureWorlds(store.getLessonProgressRecords()))).toBe(
      true,
    );
  });

  it('persists soundEngine mute/volume and maintains 1:1 en/km translation keys', () => {
    const engine = new SynthesizedSoundEngine();
    engine.setVolume(0.45);
    expect(engine.getVolume()).toBe(0.45);
    expect(engine.isMuted()).toBe(false);
    engine.toggleMute();
    expect(engine.isMuted()).toBe(true);

    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const kmKeys = Object.keys(TRANSLATIONS.km).sort();
    expect(kmKeys).toEqual(enKeys);
  });
});
