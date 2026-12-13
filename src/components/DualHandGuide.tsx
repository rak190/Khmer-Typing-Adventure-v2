import { motion, AnimatePresence } from 'framer-motion';
import type { KhmerKey } from '../data/keyboardMap';

export type ActiveFingerSpec = {
  hand: KhmerKey['hand'];
  finger: KhmerKey['finger'];
  shiftSide?: 'left' | 'right' | null;
  altGr?: boolean;
};

type IllustratedHandProps = {
  side: 'left' | 'right';
  primaryFinger: KhmerKey['finger'] | null;
  modifierFinger: KhmerKey['finger'] | null;
};

/**
 * Smooth, anatomically styled semi-transparent illustrated SVG hand positioned over
 * the foreground bottom edge of the NiDA keyboard (matching the reference artwork).
 */
function IllustratedHandSvg({
  side,
  primaryFinger,
  modifierFinger,
}: IllustratedHandProps) {
  const isLeft = side === 'left';

  const fingerDefs: Array<{
    id: KhmerKey['finger'];
    path: string;
    nailCx: number;
    nailCy: number;
    tipX: number;
    tipY: number;
  }> = [
    {
      id: 'pinky',
      path: 'M 22 108 C 16 86, 13 64, 15 46 C 16 36, 29 36, 31 46 C 33 63, 35 84, 38 104 Z',
      nailCx: 23,
      nailCy: 46,
      tipX: 23,
      tipY: 42,
    },
    {
      id: 'ring',
      path: 'M 42 102 C 39 76, 38 48, 41 26 C 43 16, 58 16, 60 27 C 62 49, 62 76, 62 100 Z',
      nailCx: 50.5,
      nailCy: 26,
      tipX: 50.5,
      tipY: 22,
    },
    {
      id: 'middle',
      path: 'M 66 98 C 66 70, 67 40, 71 17 C 73 7, 89 7, 91 18 C 93 41, 92 71, 90 98 Z',
      nailCx: 81,
      nailCy: 17,
      tipX: 81,
      tipY: 13,
    },
    {
      id: 'index',
      path: 'M 94 102 C 97 76, 100 50, 105 28 C 108 18, 123 20, 123 31 C 122 54, 118 80, 114 106 Z',
      nailCx: 114,
      nailCy: 29,
      tipX: 114,
      tipY: 25,
    },
    {
      id: 'thumb',
      path: 'M 118 130 C 134 114, 148 96, 156 80 C 161 70, 174 77, 169 88 C 160 109, 146 130, 128 148 Z',
      nailCx: 162,
      nailCy: 83,
      tipX: 162,
      tipY: 80,
    },
  ];

  const gradId = `skin-${side}`;
  const glowCyanId = `glow-cyan-${side}`;
  const glowAmberId = `glow-amber-${side}`;

  return (
    <svg
      viewBox="0 0 185 168"
      className="h-[112px] w-[132px] xl:h-[130px] xl:w-[152px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
      style={{ transform: isLeft ? undefined : 'scaleX(-1)' }}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbd3b4" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#e8a982" stopOpacity="0.88" />
        </linearGradient>
        <radialGradient id={glowCyanId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#38f2ff" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#38f2ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={glowAmberId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.95" />
          <stop offset="45%" stopColor="#fbbf24" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Fingers */}
      {fingerDefs.map((f) => {
        const isPrimary = primaryFinger === f.id;
        const isModifier = !isPrimary && modifierFinger === f.id;
        const isLit = isPrimary || isModifier;

        return (
          <motion.g
            key={f.id}
            animate={{ y: isLit ? -7 : 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 24 }}
          >
            {/* Radial fingertip aura glow */}
            {isLit && (
              <motion.circle
                cx={f.tipX}
                cy={f.tipY}
                r={24}
                fill={`url(#${isPrimary ? glowCyanId : glowAmberId})`}
                initial={{ opacity: 0.4, scale: 0.9 }}
                animate={{ opacity: [0.55, 0.95, 0.55], scale: [0.95, 1.12, 0.95] }}
                transition={{ duration: 1.0, repeat: Infinity }}
              />
            )}

            {/* Smooth curved finger silhouette */}
            <path
              d={f.path}
              fill={`url(#${gradId})`}
              stroke={isPrimary ? '#38f2ff' : isModifier ? '#fbbf24' : '#9c6648'}
              strokeWidth={isLit ? 2.4 : 1.7}
              strokeLinejoin="round"
            />

            {/* Soft fingernail highlight */}
            <ellipse
              cx={f.nailCx}
              cy={f.nailCy}
              rx={5.2}
              ry={6.2}
              fill={isPrimary ? '#e0fcff' : '#fde8d7'}
              opacity={isLit ? 0.95 : 0.72}
            />
          </motion.g>
        );
      })}

      {/* Smooth Curved Palm & Wrist Base */}
      <path
        d="M 22 104 C 28 95, 98 92, 118 102 C 132 110, 134 138, 124 168 L 28 168 C 18 144, 16 118, 22 104 Z"
        fill={`url(#${gradId})`}
        stroke="#9c6648"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Subtle knuckle contour lines */}
      <path
        d="M 38 112 Q 68 106 102 112"
        fill="none"
        stroke="#b57a59"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.5"
      />
    </svg>
  );
}

function resolveHandFingers(side: 'left' | 'right', active: ActiveFingerSpec | null) {
  let primaryFinger: KhmerKey['finger'] | null = null;
  let modifierFinger: KhmerKey['finger'] | null = null;

  if (active) {
    if (active.hand === side) {
      primaryFinger = active.finger;
    } else if (active.hand === 'thumb' && side === 'right') {
      primaryFinger = 'thumb';
    }

    if (active.shiftSide === side) {
      modifierFinger = 'pinky';
    }
    if (active.altGr && side === 'right') {
      modifierFinger = 'thumb';
    }
  }

  return { primaryFinger, modifierFinger };
}

/**
 * Foreground Semi-Transparent Dual Hands positioned gently over the lower edge
 * of the NiDA keyboard (`pointer-events-none`), matching the reference mockup.
 */
export function ForegroundHandsOverlay({
  active,
  visible = true,
}: {
  active: ActiveFingerSpec | null;
  visible?: boolean;
}) {
  const left = resolveHandFingers('left', active);
  const right = resolveHandFingers('right', active);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 0.84, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.2 }}
          data-testid="foreground-hands-overlay"
          className="pointer-events-none absolute inset-x-0 -bottom-5 z-20 flex select-none items-end justify-center gap-24 xl:gap-32"
        >
          <IllustratedHandSvg
            side="left"
            primaryFinger={left.primaryFinger}
            modifierFinger={left.modifierFinger}
          />
          <IllustratedHandSvg
            side="right"
            primaryFinger={right.primaryFinger}
            modifierFinger={right.modifierFinger}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Backward-compatible single-side export */
export function DualHandGuide({
  side,
  active,
}: {
  side: 'left' | 'right';
  active: ActiveFingerSpec | null;
}) {
  const resolved = resolveHandFingers(side, active);
  return (
    <IllustratedHandSvg
      side={side}
      primaryFinger={resolved.primaryFinger}
      modifierFinger={resolved.modifierFinger}
    />
  );
}
