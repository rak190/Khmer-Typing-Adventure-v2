import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, Monitor } from 'lucide-react';

const MIN_DESKTOP_WIDTH = 1024;

export function DesktopGate({ children }: { children: ReactNode }) {
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );

  useEffect(() => {
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  if (viewportWidth < MIN_DESKTOP_WIDTH) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-slate-950 px-6 text-center text-slate-100">
        <div className="max-w-md rounded-2xl border border-amber-400/30 bg-slate-900/90 p-8 shadow-2xl">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
            <Monitor className="h-8 w-8" />
          </div>
          <h1 className="font-khmer text-2xl font-bold text-amber-300">
            សូមបើកលើកុំព្យូទ័រ Desktop ឬ Laptop
          </h1>
          <p className="mt-2 text-lg font-semibold text-white">
            Please open on a Desktop or Laptop with a keyboard
          </p>
          <p className="font-khmer mt-3 text-sm text-slate-300">
            កម្មវិធីហាត់វាយអក្សរខ្មែរ Khmer Typing Adventure v2 ត្រូវការអេក្រង់ធំ (≥ 1024px) និងក្តារចុចពិតប្រាកដសម្រាប់ហាត់ម្រាមដៃ។
          </p>
          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/80 px-4 py-2 text-xs text-slate-300">
            <Keyboard className="h-4 w-4 text-emerald-400" />
            <span>Current width: {viewportWidth}px · Required: ≥ {MIN_DESKTOP_WIDTH}px</span>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
