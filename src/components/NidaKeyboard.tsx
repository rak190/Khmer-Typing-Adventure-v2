import {
  hasTactileBump,
  khmerKeyboardRows,
  type KhmerKey,
  type KhmerKeyboardKey,
} from '../data/keyboardMap';
import type { KeystrokeStep } from '../engine/khmerSyllableCoach';
import type { ModifierState } from '../engine/nidaInputEngine';
import { DualHandGuide, type ActiveFingerSpec } from './DualHandGuide';

const FINGER_ZONE_STYLES: Record<KhmerKey['finger'], string> = {
  pinky: 'border-pink-500/35 bg-pink-950/30',
  ring: 'border-amber-500/35 bg-amber-950/30',
  middle: 'border-emerald-500/35 bg-emerald-950/30',
  index: 'border-sky-500/35 bg-sky-950/30',
  thumb: 'border-violet-500/35 bg-violet-950/30',
};

function getKeyFlexGrow(key: KhmerKeyboardKey): number {
  switch (key.code) {
    case 'Backspace':
      return 1.95;
    case 'Tab':
      return 1.45;
    case 'Backslash':
      return 1.45;
    case 'CapsLock':
      return 1.75;
    case 'Enter':
      return 2.15;
    case 'ShiftLeft':
      return 2.3;
    case 'ShiftRight':
      return 2.3;
    case 'Space':
      return 6.2;
    case 'ControlLeft':
    case 'ControlRight':
      return 1.35;
    case 'AltRight':
      return 1.35;
    default:
      return 1;
  }
}

export type KeyFeedback = {
  code: string;
  ok: boolean;
  nonce: number;
} | null;

export type NidaKeyboardProps = {
  expectedStep: KeystrokeStep | null;
  pressedCodes: ReadonlySet<string>;
  modifiers: ModifierState;
  lastFeedback: KeyFeedback;
};

export function NidaKeyboard({
  expectedStep,
  pressedCodes,
  modifiers,
  lastFeedback,
}: NidaKeyboardProps) {
  const activeFinger: ActiveFingerSpec | null = expectedStep
    ? {
        hand: expectedStep.hand,
        finger: expectedStep.finger,
        shiftSide:
          expectedStep.requiredShiftCode === 'ShiftLeft'
            ? 'left'
            : expectedStep.requiredShiftCode === 'ShiftRight'
              ? 'right'
              : null,
        altGr: expectedStep.modifier === 'altgr',
      }
    : null;

  const isShiftActive = modifiers.shift || expectedStep?.modifier === 'shift';
  const isAltGrActive = modifiers.altGr || expectedStep?.modifier === 'altgr';

  return (
    <section
      className="flex h-[34%] w-full items-center justify-center gap-4 overflow-hidden bg-slate-950 px-4 py-2"
      aria-label="Virtual NiDA Physical Keyboard"
    >
      {/* Left Hand Finger Guide */}
      <div className="hidden shrink-0 lg:flex">
        <DualHandGuide side="left" active={activeFinger} />
      </div>

      {/* Full 5-Row NiDA Physical Keyboard */}
      <div
        className="flex h-full w-full max-w-[920px] flex-col justify-between gap-1 rounded-2xl border border-slate-800/90 bg-slate-900/80 p-2 shadow-inner"
        data-testid="nida-keyboard"
      >
        {khmerKeyboardRows.map((row, rowIdx) => (
          <div key={rowIdx} className="flex flex-1 items-stretch gap-1">
            {row.map((key) => {
              const isTargetKey = expectedStep?.code === key.code;
              const isTargetShift =
                expectedStep?.modifier === 'shift' &&
                expectedStep.requiredShiftCode === key.code;
              const isTargetAltGr =
                expectedStep?.modifier === 'altgr' && key.code === 'AltRight';
              const isPressed = pressedCodes.has(key.code);
              const isFeedbackMatch = lastFeedback?.code === key.code;
              const isActionOnly = Boolean(key.action && key.action !== 'space');
              const showBump = hasTactileBump(key.code);

              let stateClasses = isActionOnly
                ? 'border-slate-700/70 bg-slate-800/70 text-slate-400'
                : `${FINGER_ZONE_STYLES[key.finger]} text-slate-100`;

              if (isTargetKey) {
                stateClasses =
                  'border-amber-300 bg-amber-400/25 text-white ring-2 ring-amber-400/90 shadow-lg shadow-amber-500/25 -translate-y-0.5';
              } else if (isTargetShift || isTargetAltGr) {
                stateClasses =
                  'border-sky-300 bg-sky-500/30 text-sky-100 ring-2 ring-sky-400/90 shadow-lg shadow-sky-500/25 -translate-y-0.5';
              }

              if (isFeedbackMatch) {
                stateClasses = lastFeedback.ok
                  ? 'border-emerald-300 bg-emerald-500/35 text-emerald-100 ring-2 ring-emerald-400'
                  : 'border-rose-400 bg-rose-500/35 text-rose-100 ring-2 ring-rose-400';
              }

              if (isPressed) {
                stateClasses += ' scale-[0.96] brightness-125';
              }

              return (
                <div
                  key={key.code}
                  data-key-code={key.code}
                  data-target={isTargetKey || isTargetShift || isTargetAltGr ? 'true' : undefined}
                  style={{ flexGrow: getKeyFlexGrow(key), flexBasis: 0 }}
                  className={`relative flex select-none flex-col justify-between rounded-lg border px-1.5 py-0.5 transition-all duration-75 ${stateClasses}`}
                >
                  {isActionOnly ? (
                    <div className="flex h-full items-center justify-center">
                      <span className="text-[10px] font-semibold tracking-wide uppercase">
                        {key.code === 'ShiftLeft'
                          ? 'L-Shift'
                          : key.code === 'ShiftRight'
                            ? 'R-Shift'
                            : key.latin}
                      </span>
                    </div>
                  ) : key.action === 'space' ? (
                    <div className="flex h-full items-center justify-center gap-2">
                      <span className="text-[11px] font-semibold tracking-wide text-slate-200">
                        Space (ZWSP) · Shift+Space (␣)
                      </span>
                    </div>
                  ) : (
                    <>
                      {/* Top row: Shift Khmer (left) + AltGr Khmer (right) */}
                      <div className="flex items-start justify-between leading-none">
                        <span
                          className={`font-khmer text-[11px] xl:text-xs leading-none ${
                            isShiftActive
                              ? 'font-bold text-amber-200'
                              : 'text-slate-400'
                          }`}
                        >
                          {key.shiftKhmer ?? ''}
                        </span>
                        {key.altgrKhmer && key.altgrKhmer !== '\u200d' && (
                          <span
                            className={`font-khmer text-[10px] leading-none ${
                              isAltGrActive
                                ? 'font-bold text-sky-300'
                                : 'text-sky-400/60'
                            }`}
                          >
                            {key.altgrKhmer}
                          </span>
                        )}
                      </div>

                      {/* Bottom row: Normal Khmer (left/center) + Latin code (right) */}
                      <div className="flex items-end justify-between leading-none">
                        <span
                          className={`font-khmer text-sm xl:text-base font-bold leading-none ${
                            isShiftActive ? 'text-slate-400' : 'text-white'
                          }`}
                        >
                          {key.khmer}
                        </span>
                        <span className="font-mono text-[9px] font-semibold text-slate-400">
                          {key.latin}
                        </span>
                      </div>

                      {/* Tactile Home-Row Bump on F and J */}
                      {showBump && (
                        <span
                          className="mx-auto block h-0.5 w-3 rounded-full bg-amber-300/80"
                          aria-hidden="true"
                        />
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Right Hand Finger Guide */}
      <div className="hidden shrink-0 lg:flex">
        <DualHandGuide side="right" active={activeFinger} />
      </div>
    </section>
  );
}
