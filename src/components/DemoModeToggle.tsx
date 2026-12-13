import { useDemoMode } from '../context/DemoModeContext';

export function DemoModeToggle() {
  const { demoMode, toggleDemoMode } = useDemoMode();
  return (
    <div className="rounded-xl border border-slate-700/80 bg-slate-950/70 p-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-slate-100">
            Demo / Teacher Mode (Unlock All Stages)
          </div>
          <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
            Unlocks all 6 Worlds, 54 Levels and 6 Boss Battles for demos and QA.
            Saved student stars are never changed.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={demoMode}
          data-testid="demo-mode-toggle"
          onClick={(e) => {
            toggleDemoMode();
            e.currentTarget.blur();
          }}
          className={`relative h-6 w-11 shrink-0 rounded-full transition ${
            demoMode ? 'bg-amber-400' : 'bg-slate-700'
          }`}
        >
          <span
            className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
              demoMode ? 'translate-x-5' : ''
            }`}
          />
        </button>
      </div>
    </div>
  );
}
