import { AnimatePresence, motion } from 'framer-motion';
import { Check, Lightbulb } from 'lucide-react';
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
  const { locale } = useLocale();
  const currentEntry = plan.flatSteps[activeFlatIndex] ?? null;
  const activeClusterIndex = currentEntry?.clusterIndex ?? plan.clusters.length;
  const activeStepIndex = currentEntry?.stepIndex ?? 0;
  const activeCluster = plan.clusters[activeClusterIndex] ?? null;

  // Keep long sentences cleanly centered around the active cluster with zero overflow
  const isLongSentence = plan.clusters.length > 10;
  const windowRadius = plan.practiceMode === 'physical-key' ? 7 : 10;
  const startCluster = isLongSentence
    ? Math.max(0, activeClusterIndex - Math.floor(windowRadius / 2))
    : 0;
  const visibleClusters = isLongSentence
    ? plan.clusters.slice(startCluster, startCluster + windowRadius + 3)
    : plan.clusters;

  return (
    <section
      className="pointer-events-none relative z-20 -mt-12 flex w-full shrink-0 flex-col items-center px-4"
      aria-label="Khmer Syllable Coach Card"
    >
      {/* Floating Bilingual Wrong-Order Coach Tip Pill (sits above card, zero layout shift) */}
      <AnimatePresence mode="wait">
        {coachTip && (
          <motion.div
            key={`${coachTip.kind}-${coachTip.english}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="pointer-events-auto absolute -top-9 z-30 inline-flex items-center gap-2 rounded-full border border-amber-400/70 bg-[#1a1632]/95 px-4 py-1 text-xs text-amber-100 shadow-xl backdrop-blur-md"
            data-testid="coach-tip-banner"
          >
            <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            {locale === 'km' ? (
              <>
                <span className="font-khmer font-semibold leading-normal">
                  {coachTip.khmer}
                </span>
                <span className="text-amber-400/50">|</span>
                <span className="text-amber-200/80">{coachTip.english}</span>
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
        )}
      </AnimatePresence>

      {/* Centered Floating Gold-Bordered Dark-Indigo Coach Card */}
      <div
        className="pointer-events-auto flex w-full max-w-[640px] flex-col items-center rounded-2xl border-2 border-amber-400/75 bg-[#141730]/95 px-5 pt-1.5 pb-2 shadow-[0_14px_40px_rgba(0,0,0,0.68)] ring-1 ring-amber-200/15 backdrop-blur-md"
        data-testid="syllable-coach-card"
      >
        {/* Top Row: Large Crisp Khmer Target Word/Cluster (38px-44px, generous line-height so Coeng subscripts never clip) */}
        <div
          className="flex max-w-full items-center justify-center gap-1 overflow-hidden whitespace-nowrap"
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
                  className={`font-khmer inline-flex items-center rounded-xl px-2 text-[28px] xl:text-[34px] font-bold leading-[1.45] transition-all ${
                    isCompleted
                      ? 'text-amber-300/70'
                      : isActive
                        ? 'text-white drop-shadow-[0_0_12px_rgba(56,242,255,0.45)]'
                        : 'text-slate-400/70'
                  }`}
                >
                  {clusterPlan.cluster}
                </span>
              );
            }

            return (
              <span
                key={clusterPlan.index}
                className={`font-khmer inline-flex items-center text-[36px] xl:text-[44px] font-bold leading-[1.55] transition-all ${
                  isCompleted
                    ? 'text-amber-300/80'
                    : isActive
                      ? 'text-white drop-shadow-[0_0_14px_rgba(255,255,255,0.35)]'
                      : isLongSentence
                        ? 'text-slate-400/55'
                        : 'text-slate-300/75'
                }`}
              >
                {isSpace ? (isActive ? '␣' : '\u00A0') : clusterPlan.cluster}
              </span>
            );
          })}
        </div>

        {/* Bottom Row: Centered Step-by-Step Keystroke Chips with Gold ✓ + Cyan ACTIVE Pointer */}
        {activeCluster && (
          <div
            className="mt-0.5 flex flex-wrap items-end justify-center gap-1.5 pt-3"
            data-testid="cluster-keystroke-chips"
          >
            {activeCluster.steps.map((step, idx) => {
              const done = idx < activeStepIndex;
              const current = idx === activeStepIndex;

              return (
                <div
                  key={`${activeCluster.index}-${idx}`}
                  className="flex items-center gap-1.5"
                >
                  <div className="relative flex flex-col items-center">
                    {/* Crisp Cyan "ACTIVE" Label + Downward Pointer Triangle */}
                    {current && (
                      <div className="absolute -top-4.5 flex flex-col items-center">
                        <span className="text-[8.5px] font-black tracking-widest text-[#38f2ff] uppercase drop-shadow-[0_0_6px_rgba(56,242,255,0.85)]">
                          ACTIVE
                        </span>
                        <span
                          className="h-0 w-0 border-x-[4px] border-t-[4px] border-x-transparent border-t-[#38f2ff]"
                          aria-hidden="true"
                        />
                      </div>
                    )}

                    {/* Gold Checkmark Badge on Completed Steps */}
                    {done && (
                      <span
                        className="absolute -top-1.5 -right-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-sm"
                        aria-label="Completed step"
                      >
                        <Check className="h-2.5 w-2.5 stroke-[3.5]" />
                      </span>
                    )}

                    {/* Keystroke Chip Box */}
                    <div
                      className={`flex min-w-[50px] items-center justify-center gap-1.5 rounded-xl border px-2 py-0.5 transition-all duration-150 ${
                        done
                          ? 'border-amber-400/65 bg-amber-500/15 text-amber-200'
                          : current
                            ? 'border-2 border-[#38f2ff] bg-[#13334c] text-[#e6feff] shadow-[0_0_18px_rgba(56,242,255,0.55)]'
                            : 'border-slate-600/60 bg-[#1e2347]/90 text-slate-300'
                      }`}
                    >
                      <span className="font-khmer text-base font-bold leading-tight">
                        {step.displayGlyph}
                      </span>
                      <span
                        className={`rounded px-1 py-0.5 font-mono text-[9.5px] font-bold ${
                          current
                            ? 'bg-[#38f2ff]/20 text-[#8ff8ff]'
                            : done
                              ? 'bg-amber-400/15 text-amber-200/80'
                              : 'bg-slate-950/60 text-slate-400'
                        }`}
                      >
                        {step.displayKeyHint}
                      </span>
                    </div>
                  </div>

                  {idx < activeCluster.steps.length - 1 && (
                    <span className="text-xs font-bold text-slate-400">→</span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Subtle Optional Stage Hint when no error tip is active */}
        {!coachTip && stageHint && (
          <div className="font-khmer mt-1 max-w-full truncate text-[10.5px] text-slate-400/85 leading-normal">
            💡 {stageHint}
          </div>
        )}
      </div>
    </section>
  );
}
