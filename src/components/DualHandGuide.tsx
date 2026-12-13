import { motion } from 'framer-motion';
import type { KhmerKey } from '../data/keyboardMap';

export type ActiveFingerSpec = {
  hand: KhmerKey['hand'];
  finger: KhmerKey['finger'];
  shiftSide?: 'left' | 'right' | null;
  altGr?: boolean;
};

const FINGER_COLORS: Record<KhmerKey['finger'], string> = {
  pinky: '#f472b6',
  ring: '#fbbf24',
  middle: '#34d399',
  index: '#38bdf8',
  thumb: '#a78bfa',
};

type SingleHandProps = {
  side: 'left' | 'right';
  activeFingers: Set<KhmerKey['finger']>;
};

function HandSvg({ side, activeFingers }: SingleHandProps) {
  const isLeft = side === 'left';

  // Coordinates in a 110x120 viewBox for left hand; mirrored cleanly for right hand
  const fingers: Array<{
    id: KhmerKey['finger'];
    x: number;
    y: number;
    w: number;
    h: number;
    rx: number;
  }> = [
    { id: 'pinky', x: 10, y: 34, w: 14, h: 42, rx: 7 },
    { id: 'ring', x: 27, y: 20, w: 15, h: 52, rx: 7.5 },
    { id: 'middle', x: 45, y: 12, w: 15, h: 58, rx: 7.5 },
    { id: 'index', x: 63, y: 22, w: 15, h: 50, rx: 7.5 },
    { id: 'thumb', x: 82, y: 56, w: 16, h: 34, rx: 8 },
  ];

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 110 120"
        className="h-24 w-24 xl:h-28 xl:w-28"
        style={{ transform: isLeft ? undefined : 'scaleX(-1)' }}
        aria-label={`${side} hand finger guide`}
      >
        {/* Palm */}
        <rect
          x="14"
          y="64"
          width="66"
          height="46"
          rx="18"
          fill="#1e293b"
          stroke="#475569"
          strokeWidth="2"
        />

        {/* Fingers */}
        {fingers.map((f) => {
          const isActive = activeFingers.has(f.id);
          const color = FINGER_COLORS[f.id];

          return (
            <g key={f.id}>
              {isActive && (
                <motion.rect
                  x={f.x - 3}
                  y={f.y - 3}
                  width={f.w + 6}
                  height={f.h + 6}
                  rx={f.rx + 2}
                  fill={color}
                  initial={{ opacity: 0.2 }}
                  animate={{ opacity: [0.22, 0.55, 0.22] }}
                  transition={{ duration: 1.1, repeat: Infinity }}
                />
              )}
              <motion.rect
                x={f.x}
                y={f.y}
                width={f.w}
                height={f.h}
                rx={f.rx}
                fill={isActive ? color : '#334155'}
                stroke={isActive ? '#ffffff' : '#64748b'}
                strokeWidth={isActive ? 2 : 1.5}
                animate={{ y: isActive ? f.y - 4 : f.y }}
                transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              />
            </g>
          );
        })}
      </svg>
      <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {isLeft ? 'Left Hand' : 'Right Hand'}
      </span>
    </div>
  );
}

export function DualHandGuide({
  side,
  active,
}: {
  side: 'left' | 'right';
  active: ActiveFingerSpec | null;
}) {
  const activeFingers = new Set<KhmerKey['finger']>();

  if (active) {
    if (active.hand === side) {
      activeFingers.add(active.finger);
    } else if (active.hand === 'thumb' && side === 'right') {
      activeFingers.add('thumb');
    }

    if (active.shiftSide === side) {
      activeFingers.add('pinky');
    }

    if (active.altGr && side === 'right') {
      activeFingers.add('thumb');
    }
  }

  return <HandSvg side={side} activeFingers={activeFingers} />;
}
