import {
  hasTactileBump,
  khmerKeyboardRows,
  type KhmerKey,
  type KhmerKeyboardKey,
} from '../data/keyboardMap';
import type { KeystrokeStep } from '../engine/khmerSyllableCoach';
import type { ModifierState } from '../engine/nidaInputEngine';
import {
  ForegroundHandsOverlay,
  type ActiveFingerSpec,
} from './DualHandGuide';

// Bright, student-friendly pastel finger zones matching the reference mockup
const PASTEL_FINGER_ZONE_STYLES: Record<KhmerKey['finger'], string> = {
  pinky:
    'bg-[#72d6be] border-[#4db89f] border-b-[#36917c] text-[#0f172a]',
  ring:
    'bg-[#f6c95b] border-[#dba938] border-b-[#b88921] text-[#0f172a]',
  middle:
    'bg-[#f57c6e] border-[#d95b4d] border-b-[#b54236] text-[#0f172a]',
  index:
    'bg-[#6aa8f8] border-[#4b89db] border-b-[#326ab8] text-[#0f172a]',
  thumb:
    'bg-[#6ec6b8] border-[#4ea698] border-b-[#38877b] text-[#0f172a]',
};

const ACTION_KEY_STYLE =
  'bg-[#63aba4] border-[#498e87] border-b-[#35706a] text-[#0f172a]';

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
  showHands?: boolean;
};

export function NidaKeyboard({
  expectedStep,
  pressedCodes,
  modifiers,
  lastFeedback,
  showHands = true,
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
      className="relative flex min-h-0 flex-1 w-full items-center justify-center overflow-hidden px-4 pt-1.5 pb-2"
      aria-label="Virtual NiDA Physical Keyboard"
    >
      {/* Full 5-Row Pastel NiDA Physical Keyboard */}
      <div
        className="relative flex h-full max-h-[266px] xl:max-h-[304px] w-full max-w-[880px] flex-col justify-between gap-1 rounded-2xl border border-indigo-400/20 bg-[#0d1024]/90 p-2 shadow-[0_12px_34px_rgba(0,0,0,0.55)]"
        data-testid="nida-keyboard"
      >
        {khmerKeyboardRows.map((row, rowIdx) => (
          <div key={rowIdx} className="flex min-h-0 flex-1 items-stretch gap-1">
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
                ? ACTION_KEY_STYLE
                : PASTEL_FINGER_ZONE_STYLES[key.finger];

              if (isTargetKey) {
                stateClasses =
                  'bg-[#d8fdff] border-[#38f2ff] border-b-[#08bcd4] text-[#042f3e] ring-2 ring-[#38f2ff] shadow-[0_0_22px_rgba(56,242,255,0.95)] -translate-y-0.5 z-10';
              } else if (isTargetShift) {
                stateClasses =
                  'bg-[#fef08a] border-amber-400 border-b-amber-600 text-[#0f172a] ring-2 ring-amber-300 shadow-[0_0_18px_rgba(251,191,36,0.85)] -translate-y-0.5 z-10';
              } else if (isTargetAltGr) {
                stateClasses =
                  'bg-[#ddd6fe] border-violet-400 border-b-violet-600 text-[#1e1b4b] ring-2 ring-violet-300 shadow-[0_0_18px_rgba(167,139,250,0.85)] -translate-y-0.5 z-10';
              }

              if (isFeedbackMatch) {
                stateClasses = lastFeedback.ok
                  ? 'bg-emerald-300 border-emerald-500 border-b-emerald-700 text-emerald-950 ring-2 ring-emerald-300'
                  : 'bg-rose-400 border-rose-600 border-b-rose-800 text-white ring-2 ring-rose-300';
              }

              if (isPressed) {
                stateClasses += ' translate-y-[1px] scale-[0.97] brightness-110';
              }

              return (
                <div
                  key={key.code}
                  data-key-code={key.code}
                  data-target={
                    isTargetKey || isTargetShift || isTargetAltGr
                      ? 'true'
                      : undefined
                  }
                  style={{ flexGrow: getKeyFlexGrow(key), flexBasis: 0 }}
                  className={`relative flex select-none flex-col justify-between rounded-lg border border-b-[3px] px-1.5 py-0.5 transition-all duration-75 ${stateClasses}`}
                >
                  {isActionOnly ? (
                    <div className="flex h-full items-center justify-center">
                      <span className="text-[10px] font-extrabold tracking-wide">
                        {key.code === 'ShiftLeft'
                          ? 'L-Shift'
                          : key.code === 'ShiftRight'
                            ? 'R-Shift'
                            : key.latin}
                      </span>
                    </div>
                  ) : key.action === 'space' ? (
                    <div className="flex h-full items-center justify-center">
                      <span className="text-[11px] font-extrabold tracking-wide opacity-80">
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
                              ? 'font-extrabold text-[#0f172a]'
                              : 'font-semibold text-[#0f172a]/60'
                          }`}
                        >
                          {key.shiftKhmer ?? ''}
                        </span>
                        {key.altgrKhmer && key.altgrKhmer !== '\u200d' && (
                          <span
                            className={`font-khmer text-[10px] leading-none ${
                              isAltGrActive
                                ? 'font-extrabold text-[#312e81]'
                                : 'font-semibold text-[#0f172a]/50'
                            }`}
                          >
                            {key.altgrKhmer}
                          </span>
                        )}
                      </div>

                      {/* Bottom row: Bold Dark Khmer Glyph (left/center) + Latin label (right) */}
                      <div className="flex items-end justify-between leading-none">
                        <span
                          className={`font-khmer text-[14px] xl:text-[16px] font-extrabold leading-none ${
                            isShiftActive ? 'opacity-50' : 'opacity-100'
                          }`}
                        >
                          {key.khmer}
                        </span>
                        <span className="font-mono text-[8.5px] font-bold leading-none opacity-65">
                          {key.latin}
                        </span>
                      </div>

                      {/* Tactile Home-Row Bump on F and J */}
                      {showBump && (
                        <span
                          className="mx-auto block h-[2px] w-3.5 rounded-full bg-[#0f172a]/65"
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

        {/* Illustrated Semi-Transparent Foreground Hands */}
        <ForegroundHandsOverlay active={activeFinger} visible={showHands} />
      </div>
    </section>
  );
}
