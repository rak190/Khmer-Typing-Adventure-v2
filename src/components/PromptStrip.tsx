import { AnimatePresence, motion } from 'framer-motion';
import { Lightbulb } from 'lucide-react';
import type { CoachTip, ItemTypingPlan } from '../engine/khmerSyllableCoach';
import { useLocale } from '../i18n/LocaleContext';

export type PromptStripProps = {
  plan: ItemTypingPlan;
  activeFlatIndex: number;
  coachTip: CoachTip | null;
  stageHint?: string;
};

export function PromptStrip({
  plan,
  activeFlatIndex,
  coachTip,
  stageHint,
}: PromptStripProps) {
  const { locale, t } = useLocale();
  const currentEntry = plan.flatSteps[activeFlatIndex] ?? null;
  const activeClusterIndex = currentEntry?.clusterIndex ?? plan.clusters.length;
  const activeStepIndex = currentEntry?.stepIndex ?? 0;
  const activeCluster = plan.clusters[activeClusterIndex] ?? null;

  // Keep long sentences centered around the active cluster so zero scrolling occurs
  const windowRadius = plan.practiceMode === 'physical-key' ? 8 : 14;
  const startCluster = Math.max(0, activeClusterIndex - Math.floor(windowRadius / 2));
  const visibleClusters = plan.clusters.slice(
    startCluster,
    startCluster + windowRadius + 4,
  );

  return (
    <section
      className="relative flex h-[14%] w-full flex-col justify-center overflow-hidden border-b border-slate-800/90 bg-slate-900/95 px-6"
      aria-label="Khmer Prompt Strip"
    >
      <div className="flex items-center justify-between gap-6">
        {/* Main Large Khmer Prompt Strip (36px-44px, leading-loose so Coeng & diacritics never clip) */}
        <div
          className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden whitespace-nowrap"
          data-testid="prompt-strip-text"
        >
          {visibleClusters.map((clusterPlan) => {
            const isCompleted = clusterPlan.index < activeClusterIndex;
            const isActive = clusterPlan.index === activeClusterIndex;
            const isSpace = clusterPlan.cluster === ' ';

            if (plan.practiceMode === 'physical-key') {
              return (
                <span
                  key={clusterPlan.index}
                  className={`font-khmer inline-flex items-center rounded-xl px-3 py-0.5 text-[30px] xl:text-[36px] font-semibold transition-all ${
                    isCompleted
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : isActive
                        ? 'bg-amber-400/20 text-amber-200 ring-2 ring-amber-400/80 shadow-lg shadow-amber-500/10'
                        : 'text-slate-400'
                  }`}
                >
                  {clusterPlan.cluster}
                </span>
              );
            }

            return (
              <span
                key={clusterPlan.index}
                className={`font-khmer inline-flex items-center rounded-xl px-1 text-[36px] xl:text-[42px] font-semibold leading-loose transition-all ${
                  isCompleted
                    ? 'text-emerald-400'
                    : isActive
                      ? 'bg-amber-400/20 px-2.5 text-amber-100 ring-2 ring-amber-400/90 shadow-lg shadow-amber-500/15'
                      : 'text-slate-400'
                }`}
              >
                {isSpace ? (isActive ? '␣' : '\u00A0') : clusterPlan.cluster}
              </span>
            );
          })}
        </div>

        {/* Canonical Step-by-Step Keystroke Chips for Active Cluster */}
        {activeCluster && (
          <div
            className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/90 px-3 py-2"
            data-testid="cluster-keystroke-chips"
          >
            <span
              className={`mr-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 ${
                locale === 'km' ? 'font-khmer normal-case text-xs' : ''
              }`}
            >
              {t('stepsLabel')}
            </span>
            {activeCluster.steps.map((step, idx) => {
              const done = idx < activeStepIndex;
              const current = idx === activeStepIndex;

              return (
                <div key={`${activeCluster.index}-${idx}`} className="flex items-center gap-1.5">
                  <div
                    className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold transition-all ${
                      done
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                        : current
                          ? 'bg-amber-400/25 text-amber-200 ring-2 ring-amber-400 shadow-md shadow-amber-500/15'
                          : 'bg-slate-800/80 text-slate-400 ring-1 ring-slate-700'
                    }`}
                  >
                    <span className="font-khmer text-base leading-none">
                      {step.displayGlyph}
                    </span>
                    <span className="rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                      {step.displayKeyHint}
                    </span>
                  </div>
                  {idx < activeCluster.steps.length - 1 && (
                    <span className="text-xs font-bold text-slate-500">→</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Gentle Inline Bilingual Coaching Tip (or Stage Hint) */}
      <div className="pointer-events-none absolute right-6 bottom-1 left-6 flex items-center justify-center">
        <AnimatePresence mode="wait">
          {coachTip ? (
            <motion.div
              key={`${coachTip.kind}-${coachTip.english}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16 }}
              className="inline-flex items-center gap-2 rounded-full border border-amber-400/50 bg-amber-950/90 px-3.5 py-0.5 text-xs text-amber-100 shadow-lg"
              data-testid="coach-tip-banner"
            >
              <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              {locale === 'km' ? (
                <>
                  <span className="font-khmer font-semibold leading-normal">
                    {coachTip.khmer}
                  </span>
                  <span className="text-amber-400/50">|</span>
                  <span className="text-amber-200/75">{coachTip.english}</span>
                </>
              ) : (
                <>
                  <span className="font-semibold text-amber-100">
                    {coachTip.english}
                  </span>
                  <span className="text-amber-400/50">|</span>
                  <span className="font-khmer text-amber-200/80 leading-normal">
                    {coachTip.khmer}
                  </span>
                </>
              )}
            </motion.div>
          ) : stageHint ? (
            <motion.div
              key="stage-hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.75 }}
              exit={{ opacity: 0 }}
              className="font-khmer truncate text-[11px] text-slate-400 leading-normal"
            >
              💡 {stageHint}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </section>
  );
}
