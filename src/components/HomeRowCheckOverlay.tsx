import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Hand, Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { useLocale } from '../i18n/LocaleContext';

export const HOME_ROW_CHECK_STORAGE_KEY = 'kta_v2_homerow_checked';

export type HomeRowCheckOverlayProps = {
  onComplete: () => void;
  onSkip: () => void;
};

export function HomeRowCheckOverlay({
  onComplete,
  onSkip,
}: HomeRowCheckOverlayProps) {
  const { locale } = useLocale();
  const [fPressed, setFPressed] = useState(false);
  const [jPressed, setJPressed] = useState(false);
  const doneTimerRef = useRef<number | null>(null);
  const fRef = useRef(false);
  const jRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const persistChecked = () => {
    try {
      window.localStorage.setItem(HOME_ROW_CHECK_STORAGE_KEY, 'true');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;

      const isF = event.code === 'KeyF' || event.key.toLowerCase() === 'f';
      const isJ = event.code === 'KeyJ' || event.key.toLowerCase() === 'j';

      if (isF && !fRef.current) {
        event.preventDefault();
        fRef.current = true;
        setFPressed(true);
        soundEngine.playKeyClick(2);
      } else if (isJ && !jRef.current) {
        event.preventDefault();
        jRef.current = true;
        setJPressed(true);
        soundEngine.playKeyClick(4);
      } else {
        return;
      }

      if (fRef.current && jRef.current && doneTimerRef.current === null) {
        soundEngine.playLotusHopChime();
        persistChecked();
        doneTimerRef.current = window.setTimeout(() => {
          doneTimerRef.current = null;
          onCompleteRef.current();
        }, 300);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      if (doneTimerRef.current !== null) {
        window.clearTimeout(doneTimerRef.current);
        doneTimerRef.current = null;
      }
    };
  }, []);

  const handleSkip = () => {
    persistChecked();
    onSkip();
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 px-4 backdrop-blur-sm"
      data-testid="homerow-check-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Home-Row Finger Check"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        className="w-full max-w-lg rounded-3xl border-2 border-amber-400/75 bg-[#141730]/98 p-6 text-center shadow-[0_20px_60px_rgba(0,0,0,0.75)]"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/40">
          <Hand className="h-6 w-6" />
        </div>

        <h2 className="font-khmer text-xl font-bold text-amber-300 leading-normal">
          {locale === 'km'
            ? 'ពិនិត្យទីតាំងម្រាមដៃជួរកណ្តាល (F & J)'
            : 'Home-Row Finger Check (F & J)'}
        </h2>
        <p className="font-khmer mt-1.5 text-sm text-slate-200 leading-relaxed">
          {locale === 'km'
            ? 'ស្ទាបរកស្នាមពកតូចលើគ្រាប់ចុច F (ថ) ដោយម្រាមចង្អុលឆ្វេង និង J (្) ដោយម្រាមចង្អុលស្តាំ រួចចុចគ្រាប់ចុចទាំងពីរដើម្បីចាប់ផ្តើម!'
            : 'Feel the raised tactile bumps on F (ថ) with your left index finger and J (្) with your right index finger — press both keys to begin!'}
        </p>

        {/* Two Large Tactile-Bump Keycaps */}
        <div className="mt-5 flex items-center justify-center gap-8">
          {/* Key F */}
          <div className="flex flex-col items-center gap-2">
            <div
              data-testid="homerow-key-f"
              data-checked={fPressed ? 'true' : 'false'}
              className={`relative flex h-24 w-24 flex-col items-center justify-between rounded-2xl border-2 border-b-[5px] p-2.5 transition-all ${
                fPressed
                  ? 'border-emerald-400 bg-emerald-400/25 text-emerald-100 shadow-[0_0_24px_rgba(52,211,153,0.6)]'
                  : 'border-[#38f2ff] bg-[#6aa8f8] text-[#0f172a] shadow-[0_0_22px_rgba(56,242,255,0.65)]'
              }`}
            >
              {fPressed && (
                <span className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400 text-slate-950 shadow">
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              )}
              <span className="self-end font-mono text-xs font-extrabold opacity-75">
                F
              </span>
              <span className="font-khmer text-3xl font-extrabold leading-none">
                ថ
              </span>
              {/* Tactile Bump Bar */}
              <span
                className={`h-1 w-8 rounded-full ${
                  fPressed ? 'bg-emerald-300' : 'bg-[#0f172a]/70'
                }`}
              />
            </div>
            <span className="text-xs font-semibold text-slate-300">
              {locale === 'km' ? 'ម្រាមចង្អុលឆ្វេង' : 'Left Index'}
            </span>
          </div>

          <Sparkles className="h-5 w-5 text-amber-300/80" />

          {/* Key J */}
          <div className="flex flex-col items-center gap-2">
            <div
              data-testid="homerow-key-j"
              data-checked={jPressed ? 'true' : 'false'}
              className={`relative flex h-24 w-24 flex-col items-center justify-between rounded-2xl border-2 border-b-[5px] p-2.5 transition-all ${
                jPressed
                  ? 'border-emerald-400 bg-emerald-400/25 text-emerald-100 shadow-[0_0_24px_rgba(52,211,153,0.6)]'
                  : 'border-[#38f2ff] bg-[#6aa8f8] text-[#0f172a] shadow-[0_0_22px_rgba(56,242,255,0.65)]'
              }`}
            >
              {jPressed && (
                <span className="absolute -top-2 -right-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-400 text-slate-950 shadow">
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              )}
              <span className="self-end font-mono text-xs font-extrabold opacity-75">
                J
              </span>
              <span className="font-khmer text-3xl font-extrabold leading-none">
                ្
              </span>
              {/* Tactile Bump Bar */}
              <span
                className={`h-1 w-8 rounded-full ${
                  jPressed ? 'bg-emerald-300' : 'bg-[#0f172a]/70'
                }`}
              />
            </div>
            <span className="text-xs font-semibold text-slate-300">
              {locale === 'km' ? 'ម្រាមចង្អុលស្តាំ' : 'Right Index'}
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-700/70 pt-3.5">
          <span className="text-xs text-slate-400">
            {fPressed && jPressed
              ? locale === 'km'
                ? 'ល្អណាស់! កំពុងចាប់ផ្តើម...'
                : 'Great posture! Starting stage...'
              : locale === 'km'
                ? 'ចុច F និង J នៅលើក្តារចុចរបស់អ្នក'
                : 'Press F and J on your physical keyboard'}
          </span>

          <button
            type="button"
            data-testid="homerow-skip-btn"
            onClick={handleSkip}
            className="rounded-xl border border-slate-600 bg-slate-800/90 px-4 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-amber-400/60 hover:text-amber-200"
          >
            {locale === 'km' ? 'រំលង (Skip)' : 'Skip'}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
