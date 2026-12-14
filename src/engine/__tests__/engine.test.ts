import { describe, expect, it } from 'vitest';
import {
  buildItemTypingPlan,
  decomposeClusterToSteps,
  diagnoseMistake,
  getOppositeShiftCode,
  normalizeKhmerClusters,
  segmentKhmerGraphemes,
} from '../khmerSyllableCoach';
import {
  KHMER_ZWSP,
  resolveVirtualNidaKey,
} from '../nidaInputEngine';
import { findKhmerKeyByOutput } from '../../data/keyboardMap';
import { LocalStorageProgressStore } from '../../storage/progressStore';

function mockKeyEvent(
  code: string,
  opts?: { shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altGraph?: boolean },
) {
  return {
    code,
    shiftKey: Boolean(opts?.shiftKey),
    altKey: Boolean(opts?.altKey),
    ctrlKey: Boolean(opts?.ctrlKey),
    metaKey: Boolean(opts?.metaKey),
    getModifierState: (key: string) => key === 'AltGraph' && Boolean(opts?.altGraph),
  };
}

describe('khmerSyllableCoach', () => {
  it('decomposes ត្រា into exact canonical NiDA sequence [ត(T)] -> [្(J)] -> [រ(R)] -> [ា(A)]', () => {
    const clusters = segmentKhmerGraphemes('ត្រា');
    expect(clusters).toEqual(['ត្រា']);

    const steps = decomposeClusterToSteps('ត្រា');
    expect(steps.map((s) => s.output)).toEqual(['ត', '្', 'រ', 'ា']);
    expect(steps.map((s) => s.code)).toEqual(['KeyT', 'KeyJ', 'KeyR', 'KeyA']);
  });

  it('handles multi-codepoint NiDA shortcuts like ាំ (Shift+KeyA) with opposite-hand Right Shift', () => {
    const steps = decomposeClusterToSteps('កាំ');
    expect(steps.map((s) => s.output)).toEqual(['ក', 'ាំ']);
    expect(steps[1].code).toBe('KeyA');
    expect(steps[1].modifier).toBe('shift');
    expect(steps[1].requiredShiftCode).toBe('ShiftRight');
  });

  it('computes opposite-hand Shift correctly', () => {
    expect(getOppositeShiftCode('left')).toBe('ShiftRight');
    expect(getOppositeShiftCode('right')).toBe('ShiftLeft');
  });

  it('builds physical-key plans for World 1 warmup items with clean Khmer-only labels', () => {
    const plan = buildItemTypingPlan('KeyF KeyD Space KeyF', 'physical-key');
    expect(plan.clusters).toHaveLength(4);
    expect(plan.flatSteps.map((s) => s.step.code)).toEqual([
      'KeyF',
      'KeyD',
      'Space',
      'KeyF',
    ]);
    expect(plan.clusters.map((c) => c.cluster)).toEqual(['ថ', 'ដ', '␣', 'ថ']);
    expect(plan.flatSteps.map((s) => s.step.displayGlyph)).toEqual([
      'ថ',
      'ដ',
      '␣',
      'ថ',
    ]);
  });

  it('detects visual-left vowel pressed before consonant (e.g. េ before ត)', () => {
    const plan = buildItemTypingPlan('តេ', 'unicode-output');
    const expected = plan.flatSteps[0].step; // ត
    const wrongEvent = resolveVirtualNidaKey(mockKeyEvent('KeyE'))!; // េ
    const tip = diagnoseMistake(expected, wrongEvent, plan.clusters[0].steps, 0);

    expect(tip).not.toBeNull();
    expect(tip?.kind).toBe('visual-left-vowel');
    expect(tip?.khmer).toContain('េ');
  });

  it('detects visual-left circumfix vowels ៀ, ឿ, ើ, and េះ pressed before consonant', () => {
    const plan = buildItemTypingPlan('រៀន', 'unicode-output');
    const expected = plan.flatSteps[0].step; // រ
    for (const ev of [
      resolveVirtualNidaKey(mockKeyEvent('BracketLeft'))!, // ៀ
      resolveVirtualNidaKey(mockKeyEvent('BracketLeft', { shiftKey: true }))!, // ឿ
      resolveVirtualNidaKey(mockKeyEvent('Semicolon'))!, // ើ
      resolveVirtualNidaKey(mockKeyEvent('KeyV', { shiftKey: true }))!, // េះ
    ]) {
      const tip = diagnoseMistake(expected, ev, plan.clusters[0].steps, 0);
      expect(tip?.kind).toBe('visual-left-vowel');
    }
  });

  it('keeps multi-subscript Coeng clusters intact even via fallback normalization', () => {
    expect(normalizeKhmerClusters([...'ស្ត្រី'])).toEqual(['ស្ត្រី']);
    expect(segmentKhmerGraphemes('ស្ត្រី')).toEqual(['ស្ត្រី']);
    const steps = decomposeClusterToSteps('ស្ត្រី');
    expect(steps.map((s) => s.code)).toEqual([
      'KeyS',
      'KeyJ',
      'KeyT',
      'KeyJ',
      'KeyR',
      'KeyI',
    ]);
  });

  it('detects missing Coeng (KeyJ) when subscript consonant is pressed directly', () => {
    const plan = buildItemTypingPlan('ត្រា', 'unicode-output');
    const expected = plan.flatSteps[1].step; // ្ (KeyJ)
    const wrongEvent = resolveVirtualNidaKey(mockKeyEvent('KeyR'))!; // រ
    const tip = diagnoseMistake(expected, wrongEvent, plan.clusters[0].steps, 1);

    expect(tip).not.toBeNull();
    expect(tip?.kind).toBe('missing-coeng');
  });
});

describe('nidaInputEngine', () => {
  it('maps physical KeyboardEvent.code for base, Shift, and AltGr', () => {
    expect(resolveVirtualNidaKey(mockKeyEvent('KeyK'))?.value).toBe('ក');
    expect(resolveVirtualNidaKey(mockKeyEvent('KeyK', { shiftKey: true }))?.value).toBe('គ');
    expect(
      resolveVirtualNidaKey(mockKeyEvent('KeyE'), { altRightHeld: true })?.value,
    ).toBe('ឯ');
    expect(
      resolveVirtualNidaKey(mockKeyEvent('Equal'), { altRightHeld: true })?.value,
    ).toBe('៎');
  });

  it('maps official Standard Khmer NiDA number-row Shift diacritics and signs', () => {
    const cases: Array<[string, string]> = [
      ['័', 'Digit7'],
      ['ៗ', 'Digit2'],
      ['៛', 'Digit4'],
      ['៍', 'Digit6'],
      ['៏', 'Digit8'],
      ['៌', 'Minus'],
    ];
    for (const [glyph, expectedCode] of cases) {
      const match = findKhmerKeyByOutput(glyph);
      expect(match, `Missing NiDA mapping for ${glyph}`).not.toBeNull();
      expect(match?.key.code).toBe(expectedCode);
      expect(match?.modifier).toBe('shift');
    }
  });

  it('ignores CapsLock and standalone modifier keys without false typos', () => {
    expect(resolveVirtualNidaKey(mockKeyEvent('CapsLock'))).toBeNull();
    expect(resolveVirtualNidaKey(mockKeyEvent('ShiftLeft', { shiftKey: true }))).toBeNull();
    expect(resolveVirtualNidaKey(mockKeyEvent('ShiftRight', { shiftKey: true }))).toBeNull();
    expect(resolveVirtualNidaKey(mockKeyEvent('AltRight', { altGraph: true }))).toBeNull();
  });

  it('handles Khmer Space (ZWSP) vs Shift+Space cleanly based on target text', () => {
    expect(
      resolveVirtualNidaKey(mockKeyEvent('Space'), { expectedChar: KHMER_ZWSP })?.value,
    ).toBe(KHMER_ZWSP);
    expect(
      resolveVirtualNidaKey(mockKeyEvent('Space', { shiftKey: true }), {
        expectedChar: KHMER_ZWSP,
      })?.value,
    ).toBe(' ');
    expect(
      resolveVirtualNidaKey(mockKeyEvent('Space'), { expectedChar: ' ' })?.value,
    ).toBe(' ');
  });
});

describe('LocalStorageProgressStore', () => {
  it('saves and merges best stage and lesson progress cleanly', () => {
    const store = new LocalStorageProgressStore();
    store.clearProgress();
    store.saveStageResult({
      worldId: 1,
      levelId: 1,
      stageId: 'w1-l1-s1',
      cpm: 42,
      accuracy: 96,
      stars: 2,
      passed: true,
      completedAt: new Date().toISOString(),
    });
    const loaded = store.getStageResult('w1-l1-s1');
    expect(loaded?.cpm).toBe(42);
    expect(loaded?.accuracy).toBe(96);
    expect(store.getLessonProgressRecords()).toHaveLength(1);

    // A faster but failed run must not overwrite or blend into the passing record
    store.saveStageResult({
      worldId: 1,
      levelId: 1,
      stageId: 'w1-l1-s1',
      cpm: 120,
      accuracy: 70,
      stars: 0,
      passed: false,
      completedAt: new Date().toISOString(),
    });
    const afterFail = store.getStageResult('w1-l1-s1');
    expect(afterFail?.cpm).toBe(42);
    expect(afterFail?.accuracy).toBe(96);
    expect(afterFail?.passed).toBe(true);
  });
});
