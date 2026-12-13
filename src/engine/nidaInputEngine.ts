import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  findKhmerKeyByCode,
  findKhmerKeyByOutput,
  getKhmerKeyOutput,
  type KeyboardModifier,
  type KhmerKeyboardKey,
} from '../data/keyboardMap';

export const KHMER_ZWSP = '\u200B';

export type InputMode = 'virtual-nida' | 'native-ime';

export type ModifierState = {
  shiftLeft: boolean;
  shiftRight: boolean;
  altRight: boolean;
  shift: boolean;
  altGr: boolean;
};

export type NidaKeyEvent = {
  code: string;
  value: string;
  modifier: KeyboardModifier;
  shiftSide: 'left' | 'right' | null;
  keyDef: KhmerKeyboardKey | null;
  source: InputMode;
  isSpace: boolean;
};

const PREVENT_DEFAULT_CODES = new Set([
  'Space',
  'Slash',
  'Quote',
  'Tab',
  'Backquote',
]);

/**
 * Pure mapper from a DOM KeyboardEvent to a Virtual NiDA Khmer key event.
 * Always uses `event.code` so students can type Khmer immediately on a
 * standard English physical keyboard without changing OS keyboard layout.
 */
export function resolveVirtualNidaKey(
  event: Pick<
    KeyboardEvent,
    'code' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey' | 'getModifierState'
  >,
  options?: {
    expectedChar?: string;
    altRightHeld?: boolean;
    shiftSide?: 'left' | 'right' | null;
  },
): NidaKeyEvent | null {
  if (event.metaKey) return null;
  // Allow Ctrl+Alt (Windows AltGr), but ignore normal Ctrl shortcuts (Ctrl+C, Ctrl+R, etc.)
  if (event.ctrlKey && !event.altKey) return null;

  const keyDef = findKhmerKeyByCode(event.code);
  if (!keyDef) return null;
  if (keyDef.action && keyDef.action !== 'space') return null;

  const usingAltGr =
    Boolean(options?.altRightHeld) ||
    Boolean(event.getModifierState?.('AltGraph')) ||
    (event.ctrlKey && event.altKey);

  const modifier: KeyboardModifier = usingAltGr
    ? 'altgr'
    : event.shiftKey
      ? 'shift'
      : 'base';

  const isSpace = keyDef.action === 'space' || event.code === 'Space';
  let value: string;

  if (isSpace) {
    // NiDA standard: Shift+Space = visible space (' '), Space = ZWSP (U+200B) when target uses ZWSP,
    // or regular space (' ') when the curriculum target expects a standard space.
    if (modifier === 'shift') {
      value = ' ';
    } else if (options?.expectedChar === KHMER_ZWSP) {
      value = KHMER_ZWSP;
    } else {
      value = ' ';
    }
  } else {
    value = getKhmerKeyOutput(keyDef, modifier);
  }

  return {
    code: event.code,
    value,
    modifier,
    shiftSide: modifier === 'shift' ? (options?.shiftSide ?? null) : null,
    keyDef,
    source: 'virtual-nida',
    isSpace,
  };
}

/**
 * Converts a committed string from Native OS Khmer IME into one or more NidaKeyEvents.
 */
export function resolveNativeImeInput(
  text: string,
  expectedChar?: string,
): NidaKeyEvent[] {
  const events: NidaKeyEvent[] = [];
  if (!text) return events;

  // Try matching known 2-codepoint NiDA outputs first, otherwise single code points
  const chars = [...text];
  let i = 0;
  while (i < chars.length) {
    const pair = i + 1 < chars.length ? chars[i] + chars[i + 1] : '';
    const pairMatch = pair ? findKhmerKeyByOutput(pair) : null;
    if (pairMatch) {
      events.push({
        code: pairMatch.key.code,
        value: pair,
        modifier: pairMatch.modifier,
        shiftSide: null,
        keyDef: pairMatch.key,
        source: 'native-ime',
        isSpace: false,
      });
      i += 2;
      continue;
    }

    const ch = chars[i];
    const normalized =
      ch === KHMER_ZWSP && expectedChar === ' ' ? ' ' : ch;
    const match = findKhmerKeyByOutput(normalized);
    events.push({
      code: match?.key.code ?? (normalized === ' ' || normalized === KHMER_ZWSP ? 'Space' : 'Unidentified'),
      value: normalized,
      modifier: match?.modifier ?? 'base',
      shiftSide: null,
      keyDef: match?.key ?? null,
      source: 'native-ime',
      isSpace: normalized === ' ' || normalized === KHMER_ZWSP,
    });
    i += 1;
  }

  return events;
}

export type UseNidaInputEngineOptions = {
  mode: InputMode;
  enabled: boolean;
  expectedChar?: string;
  onKeyInput: (event: NidaKeyEvent) => void;
  onBackspace?: () => void;
};

export function useNidaInputEngine({
  mode,
  enabled,
  expectedChar,
  onKeyInput,
  onBackspace,
}: UseNidaInputEngineOptions) {
  const [pressedCodes, setPressedCodes] = useState<Set<string>>(() => new Set());
  const [modifiers, setModifiers] = useState<ModifierState>({
    shiftLeft: false,
    shiftRight: false,
    altRight: false,
    shift: false,
    altGr: false,
  });

  const altRightHeldRef = useRef(false);
  const shiftLeftHeldRef = useRef(false);
  const shiftRightHeldRef = useRef(false);
  const onKeyInputRef = useRef(onKeyInput);
  const onBackspaceRef = useRef(onBackspace);
  const expectedCharRef = useRef(expectedChar);

  onKeyInputRef.current = onKeyInput;
  onBackspaceRef.current = onBackspace;
  expectedCharRef.current = expectedChar;

  const syncModifiers = useCallback((event?: KeyboardEvent) => {
    const shiftLeft = shiftLeftHeldRef.current;
    const shiftRight = shiftRightHeldRef.current;
    const altRight =
      altRightHeldRef.current ||
      Boolean(event?.getModifierState?.('AltGraph')) ||
      Boolean(event?.ctrlKey && event?.altKey);
    const shift = shiftLeft || shiftRight || Boolean(event?.shiftKey);

    setModifiers({
      shiftLeft,
      shiftRight,
      altRight,
      shift,
      altGr: altRight,
    });
  }, []);

  useEffect(() => {
    const isInteractiveControl = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      if (target.dataset.nidaImeInput === 'true') return false;
      return tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON';
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'ShiftLeft') shiftLeftHeldRef.current = true;
      if (event.code === 'ShiftRight') shiftRightHeldRef.current = true;
      if (event.code === 'AltRight') altRightHeldRef.current = true;

      setPressedCodes((prev) => {
        if (prev.has(event.code)) return prev;
        const next = new Set(prev);
        next.add(event.code);
        return next;
      });
      syncModifiers(event);

      if (!enabled) return;

      const target = event.target;
      if (target instanceof HTMLSelectElement && mode === 'virtual-nida') {
        // A <select> keeps focus when its dropdown closes without a change. Hand typing keys
        // back to the engine instead of swallowing them (and triggering option type-ahead).
        const keyDef = findKhmerKeyByCode(event.code);
        const isTypeable = Boolean(keyDef && (!keyDef.action || keyDef.action === 'space'));
        if (!isTypeable || event.metaKey || (event.ctrlKey && !event.altKey)) return;
        target.blur();
      } else if (isInteractiveControl(target)) {
        return;
      }

      if (event.code === 'Backspace') {
        if (mode === 'virtual-nida') {
          event.preventDefault();
          onBackspaceRef.current?.();
        }
        return;
      }

      if (mode !== 'virtual-nida') {
        // Native OS Khmer IME handles character emission via the hidden input
        return;
      }

      if (PREVENT_DEFAULT_CODES.has(event.code)) {
        event.preventDefault();
      }

      const shiftSide = shiftRightHeldRef.current
        ? 'right'
        : shiftLeftHeldRef.current
          ? 'left'
          : null;

      const resolved = resolveVirtualNidaKey(event, {
        expectedChar: expectedCharRef.current,
        altRightHeld: altRightHeldRef.current,
        shiftSide,
      });

      if (resolved) {
        event.preventDefault();
        // Ignore OS auto-repeat: holding a key must not register extra hits or mistakes.
        if (event.repeat) return;
        onKeyInputRef.current(resolved);
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'ShiftLeft') shiftLeftHeldRef.current = false;
      if (event.code === 'ShiftRight') shiftRightHeldRef.current = false;
      if (event.code === 'AltRight') altRightHeldRef.current = false;

      setPressedCodes((prev) => {
        if (!prev.has(event.code)) return prev;
        const next = new Set(prev);
        next.delete(event.code);
        return next;
      });
      syncModifiers(event);
    };

    const handleBlur = () => {
      shiftLeftHeldRef.current = false;
      shiftRightHeldRef.current = false;
      altRightHeldRef.current = false;
      setPressedCodes(new Set());
      setModifiers({
        shiftLeft: false,
        shiftRight: false,
        altRight: false,
        shift: false,
        altGr: false,
      });
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [enabled, mode, syncModifiers]);

  const emitNativeImeText = useCallback((text: string) => {
    if (!enabled || mode !== 'native-ime') return;
    const events = resolveNativeImeInput(text, expectedCharRef.current);
    for (const ev of events) {
      // Commit each character synchronously so the next one is validated against fresh state
      // (multi-character IME commits would otherwise all be checked against the same step).
      flushSync(() => onKeyInputRef.current(ev));
    }
  }, [enabled, mode]);

  return {
    pressedCodes,
    modifiers,
    emitNativeImeText,
  };
}
