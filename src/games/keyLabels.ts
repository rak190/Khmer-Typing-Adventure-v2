import type { StagePracticeMode } from '../data/lessonCurriculum';
import {
  buildItemTypingPlan,
  type ItemTypingPlan,
  type KeystrokeStep,
} from '../engine/khmerSyllableCoach';

export const UPCOMING_KEY_LABEL_COUNT = 8;

/** Exact glyph shown for a single keystroke (never sliced; Space/ZWSP -> ␣). */
export function formatKeyStepLabel(step: KeystrokeStep): string {
  if (step.code === 'Space' || step.output === ' ' || step.output === '\u200B') {
    return '␣';
  }
  return step.output || step.displayGlyph || step.latin;
}

/**
 * Builds the queue of exact target glyphs for the next keystrokes, starting at
 * `startFlatStepIndex` of the current item and falling through to following items.
 */
export function buildUpcomingKeyLabels(
  items: readonly string[],
  itemIndex: number,
  startFlatStepIndex: number,
  currentPlan: ItemTypingPlan,
  practiceMode: StagePracticeMode,
  loop: boolean,
  count: number = UPCOMING_KEY_LABEL_COUNT,
): string[] {
  const labels: string[] = [];
  for (const entry of currentPlan.flatSteps.slice(
    Math.max(0, startFlatStepIndex),
    Math.max(0, startFlatStepIndex) + count,
  )) {
    labels.push(formatKeyStepLabel(entry.step));
  }

  if (items.length === 0) return labels;

  let nextIdx = itemIndex + 1;
  let guard = 0;
  while (labels.length < count && guard < count + items.length) {
    guard += 1;
    if (nextIdx >= items.length) {
      if (!loop) break;
      nextIdx = 0;
    }
    const plan = buildItemTypingPlan(items[nextIdx] ?? '', practiceMode);
    for (const entry of plan.flatSteps) {
      if (labels.length >= count) break;
      labels.push(formatKeyStepLabel(entry.step));
    }
    nextIdx += 1;
  }
  return labels;
}
