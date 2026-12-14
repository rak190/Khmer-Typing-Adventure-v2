import {
  findKhmerKeyByCode,
  findKhmerKeyByOutput,
  type KeyboardModifier,
  type KhmerKey,
} from '../data/keyboardMap';
import type { StagePracticeMode } from '../data/lessonCurriculum';
import { KHMER_ZWSP, type NidaKeyEvent } from './nidaInputEngine';

export const KHMER_COENG = '\u17D2'; // ្

// Visual-left and circumfix dependent vowels that appear visually left of the consonant
// but MUST be typed AFTER the base consonant in canonical Khmer Unicode order.
const VISUAL_LEFT_VOWELS = new Set(['េ', 'ែ', 'ៃ', 'ោ', 'ៅ', 'ើ', 'ៀ', 'ឿ']);

// Khmer dependent vowels, signs, and Coeng that can never start a grapheme cluster.
const KHMER_COMBINING_MARK = /^[\u17B6-\u17D3\u17DD]/u;

// Multi-codepoint NiDA single-keystroke outputs present in keyboardMap.ts
const MULTI_CODEPOINT_NIDA_OUTPUTS = ['ាំ', 'ោះ', 'េះ', 'ុំ', 'ុះ'] as const;

export type KeystrokeStep = {
  output: string;
  code: string;
  latin: string;
  modifier: KeyboardModifier;
  requiredShiftCode: 'ShiftLeft' | 'ShiftRight' | null;
  hand: KhmerKey['hand'];
  finger: KhmerKey['finger'];
  displayGlyph: string;
  displayKeyHint: string;
  isPhysicalOnly?: boolean;
};

export type GraphemeClusterPlan = {
  cluster: string;
  index: number;
  steps: KeystrokeStep[];
};

export type ItemTypingPlan = {
  rawItem: string;
  practiceMode: StagePracticeMode;
  clusters: GraphemeClusterPlan[];
  flatSteps: Array<{
    clusterIndex: number;
    stepIndex: number;
    step: KeystrokeStep;
  }>;
};

export type CoachTip = {
  kind: 'visual-left-vowel' | 'missing-coeng' | 'wrong-modifier' | 'wrong-order';
  khmer: string;
  english: string;
};

export function getOppositeShiftCode(
  hand: KhmerKey['hand'],
): 'ShiftLeft' | 'ShiftRight' {
  // Opposite-hand Shift technique: Right Shift for left-hand keys, Left Shift for right-hand keys.
  return hand === 'left' ? 'ShiftRight' : 'ShiftLeft';
}

function isKhmerConsonant(ch: string): boolean {
  if (!ch) return false;
  const cp = ch.codePointAt(0) ?? 0;
  return cp >= 0x1780 && cp <= 0x17a2;
}

function formatKeyHint(latin: string, modifier: KeyboardModifier): string {
  const upper = latin === 'Space' ? 'Space' : latin.toUpperCase();
  if (modifier === 'shift') return `Shift+${upper}`;
  if (modifier === 'altgr') return `AltGr+${upper}`;
  return upper;
}

/**
 * Segments a Khmer string into grapheme clusters using Intl.Segmenter('km', { granularity: 'grapheme' }).
 */
export function segmentKhmerGraphemes(text: string): string[] {
  if (!text) return [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('km', { granularity: 'grapheme' });
    return normalizeKhmerClusters(
      Array.from(segmenter.segment(text), (seg) => seg.segment),
    );
  }
  return normalizeKhmerClusters([...text]);
}

/**
 * Re-attaches Khmer combining marks and Coeng+subscript consonants so grapheme
 * clusters stay intact across all JS engines (including no-Segmenter fallbacks).
 */
export function normalizeKhmerClusters(segments: string[]): string[] {
  const merged: string[] = [];
  for (const seg of segments) {
    const prev = merged[merged.length - 1];
    const shouldAttach =
      prev !== undefined &&
      (KHMER_COMBINING_MARK.test(seg) ||
        (prev.endsWith(KHMER_COENG) && isKhmerConsonant(seg)));
    if (shouldAttach) {
      merged[merged.length - 1] = prev + seg;
    } else {
      merged.push(seg);
    }
  }
  return merged;
}

/**
 * Truncates a Khmer string to at most `maxClusters` complete grapheme clusters
 * (never splitting a Coeng `្` + subscript consonant or dependent vowel mid-cluster).
 */
export function truncateKhmer(text: string, maxClusters: number): string {
  if (!text || maxClusters <= 0) return '';
  const clusters = segmentKhmerGraphemes(text);
  if (clusters.length <= maxClusters) return text;
  return `${clusters.slice(0, maxClusters).join('')}…`;
}

/**
 * Decomposes a single Khmer grapheme cluster (e.g. "ត្រា") into its exact canonical
 * NiDA keystroke sequence (e.g. [ត (T)] -> [្ (J)] -> [រ (R)] -> [ា (A)]).
 */
export function decomposeClusterToSteps(cluster: string): KeystrokeStep[] {
  const steps: KeystrokeStep[] = [];
  const codePoints = [...cluster];
  let i = 0;

  while (i < codePoints.length) {
    // 1. Check for 2-codepoint NiDA shortcut keys (ាំ, ោះ, េះ, ុំ, ុះ)
    const pair = i + 1 < codePoints.length ? codePoints[i] + codePoints[i + 1] : '';
    const isMultiOutput =
      pair !== '' &&
      (MULTI_CODEPOINT_NIDA_OUTPUTS as readonly string[]).includes(pair);

    if (isMultiOutput) {
      const match = findKhmerKeyByOutput(pair);
      if (match) {
        steps.push({
          output: pair,
          code: match.key.code,
          latin: match.key.latin,
          modifier: match.modifier,
          requiredShiftCode:
            match.modifier === 'shift'
              ? getOppositeShiftCode(match.key.hand)
              : null,
          hand: match.key.hand,
          finger: match.key.finger,
          displayGlyph: pair,
          displayKeyHint: formatKeyHint(match.key.latin, match.modifier),
        });
        i += 2;
        continue;
      }
    }

    const ch = codePoints[i];

    // 2. Handle ZWSP (U+200B) or standard space
    if (ch === KHMER_ZWSP || ch === ' ') {
      const spaceKey = findKhmerKeyByCode('Space');
      steps.push({
        output: ch,
        code: 'Space',
        latin: 'Space',
        modifier: 'base',
        requiredShiftCode: null,
        hand: spaceKey?.hand ?? 'thumb',
        finger: spaceKey?.finger ?? 'thumb',
        displayGlyph: ch === KHMER_ZWSP ? 'ZWSP' : '␣',
        displayKeyHint: ch === KHMER_ZWSP ? 'Space' : 'Space',
      });
      i += 1;
      continue;
    }

    // 3. Standard single-codepoint lookup in keyboardMap.ts
    const match = findKhmerKeyByOutput(ch);
    if (match) {
      const displayGlyph = ch === KHMER_COENG ? '្' : ch;
      steps.push({
        output: ch,
        code: match.key.code,
        latin: match.key.latin,
        modifier: match.modifier,
        requiredShiftCode:
          match.modifier === 'shift'
            ? getOppositeShiftCode(match.key.hand)
            : null,
        hand: match.key.hand,
        finger: match.key.finger,
        displayGlyph,
        displayKeyHint: formatKeyHint(match.key.latin, match.modifier),
      });
    }

    i += 1;
  }

  return steps;
}

/**
 * Builds a complete typing plan for either a `physical-key` stage item (e.g. "KeyF KeyD")
 * or a `unicode-output` Khmer word/sentence item (e.g. "ត្រា").
 */
export function buildItemTypingPlan(
  rawItem: string,
  practiceMode: StagePracticeMode = 'unicode-output',
): ItemTypingPlan {
  if (practiceMode === 'physical-key') {
    const tokens = rawItem.trim().split(/\s+/).filter(Boolean);
    const clusters: GraphemeClusterPlan[] = tokens.map((code, index) => {
      const key = findKhmerKeyByCode(code);
      const latin = key?.latin ?? code.replace(/^Key/, '');
      const khmer = key?.khmer ?? latin;
      const cleanGlyph = code === 'Space' || khmer === ' ' ? '␣' : khmer;
      const step: KeystrokeStep = {
        output: khmer,
        code,
        latin,
        modifier: 'base',
        requiredShiftCode: null,
        hand: key?.hand ?? 'left',
        finger: key?.finger ?? 'index',
        displayGlyph: cleanGlyph,
        displayKeyHint: latin.toUpperCase(),
        isPhysicalOnly: true,
      };
      return {
        cluster: cleanGlyph,
        index,
        steps: [step],
      };
    });

    const flatSteps = clusters.map((c, clusterIndex) => ({
      clusterIndex,
      stepIndex: 0,
      step: c.steps[0],
    }));

    return {
      rawItem,
      practiceMode,
      clusters,
      flatSteps,
    };
  }

  const rawClusters = segmentKhmerGraphemes(rawItem);
  const clusters: GraphemeClusterPlan[] = rawClusters.map((cluster, index) => ({
    cluster,
    index,
    steps: decomposeClusterToSteps(cluster),
  }));

  const flatSteps: ItemTypingPlan['flatSteps'] = [];
  clusters.forEach((clusterPlan, clusterIndex) => {
    clusterPlan.steps.forEach((step, stepIndex) => {
      flatSteps.push({ clusterIndex, stepIndex, step });
    });
  });

  return {
    rawItem,
    practiceMode,
    clusters,
    flatSteps,
  };
}

/**
 * Detects Khmer typing order and modifier mistakes and returns a gentle bilingual tip.
 */
export function diagnoseMistake(
  expectedStep: KeystrokeStep,
  actualEvent: NidaKeyEvent,
  clusterSteps: KeystrokeStep[],
  stepIndex: number,
): CoachTip | null {
  if (expectedStep.isPhysicalOnly) {
    return null;
  }

  // 1. Visual-left vowel pressed before the base consonant (e.g. pressing េ/ែ/ៃ/ោ/ៅ/ើ/ៀ/ឿ too early)
  if (
    VISUAL_LEFT_VOWELS.has([...actualEvent.value][0] ?? '') &&
    (isKhmerConsonant(expectedStep.output) || expectedStep.output === KHMER_COENG)
  ) {
    return {
      kind: 'visual-left-vowel',
      khmer: `វាយព្យញ្ជនៈមុនស្រៈជានិច្ច! ស្រៈ «${actualEvent.value}» ត្រូវវាយក្រោយព្យញ្ជនៈ។`,
      english: `Always type the consonant first — visual-left vowel "${actualEvent.value}" comes after the base consonant.`,
    };
  }

  // 2. Forgot Coeng (KeyJ / ្) and pressed the subscript consonant directly
  const nextStep = clusterSteps[stepIndex + 1];
  if (
    expectedStep.output === KHMER_COENG &&
    nextStep &&
    actualEvent.value === nextStep.output
  ) {
    return {
      kind: 'missing-coeng',
      khmer: `ចុចគ្រាប់ចុច J (្) មុនដើម្បីផ្ញើជើង «${nextStep.output}»!`,
      english: `Press J (្ Coeng) first before typing the subscript consonant "${nextStep.output}".`,
    };
  }

  // 3. Same physical key, wrong Shift / AltGr modifier
  if (actualEvent.code === expectedStep.code && actualEvent.modifier !== expectedStep.modifier) {
    if (expectedStep.modifier === 'shift') {
      const shiftSideEn =
        expectedStep.requiredShiftCode === 'ShiftRight' ? 'Right Shift' : 'Left Shift';
      const shiftSideKh =
        expectedStep.requiredShiftCode === 'ShiftRight' ? 'Shift ស្តាំ' : 'Shift ឆ្វេង';
      return {
        kind: 'wrong-modifier',
        khmer: `សង្កត់ ${shiftSideKh} + ${expectedStep.latin.toUpperCase()} ដើម្បីវាយ «${expectedStep.displayGlyph}»!`,
        english: `Hold ${shiftSideEn} + ${expectedStep.latin.toUpperCase()} for "${expectedStep.displayGlyph}".`,
      };
    }

    if (expectedStep.modifier === 'altgr') {
      return {
        kind: 'wrong-modifier',
        khmer: `សង្កត់ AltGr + ${expectedStep.latin.toUpperCase()} ដើម្បីវាយ «${expectedStep.displayGlyph}»!`,
        english: `Hold AltGr (Right Alt) + ${expectedStep.latin.toUpperCase()} for "${expectedStep.displayGlyph}".`,
      };
    }

    return {
      kind: 'wrong-modifier',
      khmer: `លែង Shift ចេញ! ចុច ${expectedStep.latin.toUpperCase()} ធម្មតាសម្រាប់ «${expectedStep.displayGlyph}»។`,
      english: `Release Shift — press ${expectedStep.latin.toUpperCase()} without Shift for "${expectedStep.displayGlyph}".`,
    };
  }

  // 4. Pressed a later step in the same cluster out of canonical order
  const laterMatch = clusterSteps
    .slice(stepIndex + 1)
    .find((s) => s.output === actualEvent.value);
  if (laterMatch) {
    return {
      kind: 'wrong-order',
      khmer: `វាយតាមលំដាប់ Unicode៖ ចុច «${expectedStep.displayGlyph}» (${expectedStep.displayKeyHint}) មុន «${laterMatch.displayGlyph}»។`,
      english: `Follow canonical order: type "${expectedStep.displayGlyph}" (${expectedStep.displayKeyHint}) before "${laterMatch.displayGlyph}".`,
    };
  }

  return null;
}
