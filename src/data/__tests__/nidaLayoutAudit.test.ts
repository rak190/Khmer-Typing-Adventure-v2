import { describe, expect, it } from 'vitest';
import {
  findKhmerKeyByCode,
  findKhmerKeyByOutput,
  getKhmerKeyOutput,
} from '../keyboardMap';
import { lessonCurriculum } from '../lessonCurriculum';
import { KHMER_CHALLENGE_PRESETS } from '../challengeTexts';
import {
  buildItemTypingPlan,
  decomposeClusterToSteps,
} from '../../engine/khmerSyllableCoach';

type ExpectedKeySpec = {
  code: string;
  base: string;
  shift: string;
  altgr?: string;
};

const OFFICIAL_NIDA_LAYOUT: readonly ExpectedKeySpec[] = [
  // Number row
  { code: 'Backquote', base: '«', shift: '»', altgr: '\u200d' },
  { code: 'Digit1', base: '១', shift: '!' },
  { code: 'Digit2', base: '២', shift: 'ៗ', altgr: '@' },
  { code: 'Digit3', base: '៣', shift: '"' },
  { code: 'Digit4', base: '៤', shift: '៛', altgr: '$' },
  { code: 'Digit5', base: '៥', shift: '%' },
  { code: 'Digit6', base: '៦', shift: '៍' },
  { code: 'Digit7', base: '៧', shift: '័' },
  { code: 'Digit8', base: '៨', shift: '៏' },
  { code: 'Digit9', base: '៩', shift: '(' },
  { code: 'Digit0', base: '០', shift: ')' },
  { code: 'Minus', base: 'ឥ', shift: '៌' },
  { code: 'Equal', base: 'ឲ', shift: '=', altgr: '៎' },

  // Top letter row
  { code: 'KeyQ', base: 'ឆ', shift: 'ឈ' },
  { code: 'KeyW', base: 'ឹ', shift: 'ឺ' },
  { code: 'KeyE', base: 'េ', shift: 'ែ', altgr: 'ឯ' },
  { code: 'KeyR', base: 'រ', shift: 'ឬ', altgr: 'ឫ' },
  { code: 'KeyT', base: 'ត', shift: 'ទ' },
  { code: 'KeyY', base: 'យ', shift: 'ួ' },
  { code: 'KeyU', base: 'ុ', shift: 'ូ' },
  { code: 'KeyI', base: 'ិ', shift: 'ី', altgr: 'ឦ' },
  { code: 'KeyO', base: 'ោ', shift: 'ៅ', altgr: 'ឱ' },
  { code: 'KeyP', base: 'ផ', shift: 'ភ', altgr: 'ឰ' },
  { code: 'BracketLeft', base: 'ៀ', shift: 'ឿ', altgr: 'ឩ' },
  { code: 'BracketRight', base: 'ឪ', shift: 'ឧ', altgr: 'ឳ' },
  { code: 'Backslash', base: 'ឮ', shift: 'ឭ', altgr: '\\' },

  // Home row
  { code: 'KeyA', base: 'ា', shift: 'ាំ' },
  { code: 'KeyS', base: 'ស', shift: 'ៃ' },
  { code: 'KeyD', base: 'ដ', shift: 'ឌ' },
  { code: 'KeyF', base: 'ថ', shift: 'ធ' },
  { code: 'KeyG', base: 'ង', shift: 'អ' },
  { code: 'KeyH', base: 'ហ', shift: 'ះ' },
  { code: 'KeyJ', base: '្', shift: 'ញ' },
  { code: 'KeyK', base: 'ក', shift: 'គ' },
  { code: 'KeyL', base: 'ល', shift: 'ឡ' },
  { code: 'Semicolon', base: 'ើ', shift: 'ោះ' },
  { code: 'Quote', base: '់', shift: '៉' },

  // Bottom row
  { code: 'KeyZ', base: 'ឋ', shift: 'ឍ' },
  { code: 'KeyX', base: 'ខ', shift: 'ឃ' },
  { code: 'KeyC', base: 'ច', shift: 'ជ' },
  { code: 'KeyV', base: 'វ', shift: 'េះ' },
  { code: 'KeyB', base: 'ប', shift: 'ព' },
  { code: 'KeyN', base: 'ន', shift: 'ណ' },
  { code: 'KeyM', base: 'ម', shift: 'ំ' },
  { code: 'Comma', base: 'ុំ', shift: 'ុះ', altgr: ',' },
  { code: 'Period', base: '។', shift: '៕', altgr: '.' },
  { code: 'Slash', base: '៊', shift: '?', altgr: '/' },
];

describe('Standard Khmer NiDA Layout Full Audit', () => {
  it('matches every official NiDA key across all 4 rows (Base, Shift, AltGr)', () => {
    for (const spec of OFFICIAL_NIDA_LAYOUT) {
      const key = findKhmerKeyByCode(spec.code);
      expect(key, `Missing key ${spec.code}`).toBeDefined();
      expect(getKhmerKeyOutput(key!, 'base'), `${spec.code} base`).toBe(spec.base);
      expect(getKhmerKeyOutput(key!, 'shift'), `${spec.code} shift`).toBe(spec.shift);
      expect(key!.altgrKhmer, `${spec.code} altgr`).toBe(spec.altgr);
    }

    // Confirm no misplaced AltGr duplicates on Semicolon or Quote
    expect(findKhmerKeyByCode('Semicolon')?.altgrKhmer).toBeUndefined();
    expect(findKhmerKeyByCode('Quote')?.altgrKhmer).toBeUndefined();
  });

  it('resolves key NiDA diacritics, consonants, Coeng ្ត (j+t), and multi-codepoint shortcuts accurately', () => {
    expect(findKhmerKeyByOutput('័')).toMatchObject({
      key: { code: 'Digit7' },
      modifier: 'shift',
    });
    expect(findKhmerKeyByOutput('ៗ')).toMatchObject({
      key: { code: 'Digit2' },
      modifier: 'shift',
    });
    expect(findKhmerKeyByOutput('៛')).toMatchObject({
      key: { code: 'Digit4' },
      modifier: 'shift',
    });
    expect(findKhmerKeyByOutput('៍')).toMatchObject({
      key: { code: 'Digit6' },
      modifier: 'shift',
    });
    expect(findKhmerKeyByOutput('៏')).toMatchObject({
      key: { code: 'Digit8' },
      modifier: 'shift',
    });
    expect(findKhmerKeyByOutput('៌')).toMatchObject({
      key: { code: 'Minus' },
      modifier: 'shift',
    });
    expect(findKhmerKeyByOutput('៎')).toMatchObject({
      key: { code: 'Equal' },
      modifier: 'altgr',
    });
    expect(findKhmerKeyByOutput('ដ')).toMatchObject({
      key: { code: 'KeyD' },
      modifier: 'base',
    });
    expect(findKhmerKeyByOutput('ត')).toMatchObject({
      key: { code: 'KeyT' },
      modifier: 'base',
    });

    // Coeng ្ត must decompose to KeyJ (្) then KeyT (ត), never KeyD (ដ)
    const coengTaSteps = decomposeClusterToSteps('ស្ត');
    expect(coengTaSteps.map((s) => s.code)).toEqual(['KeyS', 'KeyJ', 'KeyT']);

    // All 5 multi-codepoint NiDA shortcuts decompose to a single keystroke each
    const shortcuts: Array<[string, string, 'base' | 'shift']> = [
      ['កាំ', 'KeyA', 'shift'],
      ['កោះ', 'Semicolon', 'shift'],
      ['កេះ', 'KeyV', 'shift'],
      ['កុំ', 'Comma', 'base'],
      ['កុះ', 'Comma', 'shift'],
    ];
    for (const [cluster, code, modifier] of shortcuts) {
      const steps = decomposeClusterToSteps(cluster);
      expect(steps).toHaveLength(2);
      expect(steps[1].code).toBe(code);
      expect(steps[1].modifier).toBe(modifier);
    }
  });

  it('verifies 100% of lessonCurriculum.ts and challengeTexts.ts items have zero unmapped chars, zero j+d mismatches, and zero stale AltGr hints', () => {
    const staleHintPattern = /AltGr\s*\+\s*(Quote|Semicolon|;)/i;
    const decomposedVowelPattern = /\u17C1[\u17B6\u17B8\u17BD\u17C0\u17B7]/;
    let checkedCurriculumItems = 0;
    let checkedChallengeItems = 0;

    for (const world of lessonCurriculum) {
      for (const level of world.levels) {
        expect(staleHintPattern.test(level.objective), `Stale objective in W${world.id} L${level.id}`).toBe(false);
        expect(staleHintPattern.test(level.unicodeOutputExplained ?? ''), `Stale explanation in W${world.id} L${level.id}`).toBe(false);

        for (const stage of level.stages) {
          expect(staleHintPattern.test(stage.titleEn), `Stale titleEn in ${stage.id}`).toBe(false);
          expect(staleHintPattern.test(stage.mission), `Stale mission in ${stage.id}`).toBe(false);
          if (stage.hint) {
            expect(staleHintPattern.test(stage.hint), `Stale hint in ${stage.id}`).toBe(false);
          }

          for (const item of stage.items) {
            checkedCurriculumItems += 1;
            expect(item.includes('\u17D2\u178A'), `Accidental j+d (្ដ) in ${stage.id}: ${item}`).toBe(false);
            expect(decomposedVowelPattern.test(item), `Decomposed vowel in ${stage.id}: ${item}`).toBe(false);

            const mode = stage.practiceMode ?? 'unicode-output';
            const plan = buildItemTypingPlan(item, mode);
            expect(plan.flatSteps.length, `Empty plan in ${stage.id}: ${item}`).toBeGreaterThan(0);
            if (mode === 'unicode-output') {
              const reconstructed = plan.flatSteps.map((e) => e.step.output).join('');
              expect(reconstructed, `Unmapped char in ${stage.id}: ${item}`).toBe(item);
            }
          }
        }
      }
    }

    for (const preset of KHMER_CHALLENGE_PRESETS) {
      for (const item of preset.items) {
        checkedChallengeItems += 1;
        expect(item.includes('\u17D2\u178A'), `Accidental j+d (្ដ) in ${preset.id}: ${item}`).toBe(false);
        expect(decomposedVowelPattern.test(item), `Decomposed vowel in ${preset.id}: ${item}`).toBe(false);

        const plan = buildItemTypingPlan(item, 'unicode-output');
        expect(plan.flatSteps.length, `Empty plan in ${preset.id}: ${item}`).toBeGreaterThan(0);
        const reconstructed = plan.flatSteps.map((e) => e.step.output).join('');
        expect(reconstructed, `Unmapped char in ${preset.id}: ${item}`).toBe(item);
      }
    }

    expect(checkedCurriculumItems).toBeGreaterThan(1000);
    expect(checkedChallengeItems).toBeGreaterThanOrEqual(70);
  });
});
