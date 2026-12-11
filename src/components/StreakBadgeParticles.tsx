import React from 'react';
import { motion } from 'motion/react';

export type StreakParticleTheme = 'ember' | 'gold' | 'emerald';

const PALETTES: Record<StreakParticleTheme, string[]> = {
  ember: ['#e54d2e', '#f97316', '#f59e0b', '#fb7185', '#fbbf24'],
  gold: ['#f59e0b', '#fbbf24', '#fde047', '#fb923c', '#34d399'],
  emerald: ['#10b981', '#34d399', '#38bdf8', '#fbbf24', '#e54d2e'],
};

const FLOATING_SPECS = [
  { id: 0, left: '12%', size: 4, drift: 7, duration: 3.1, delay: 0.0, shape: 'circle' as const },
  { id: 1, left: '26%', size: 5, drift: -8, duration: 3.6, delay: 0.6, shape: 'diamond' as const },
  { id: 2, left: '42%', size: 3.5, drift: 6, duration: 2.9, delay: 1.1, shape: 'circle' as const },
  { id: 3, left: '58%', size: 5, drift: -7, duration: 3.4, delay: 0.3, shape: 'diamond' as const },
  { id: 4, left: '72%', size: 4, drift: 9, duration: 3.2, delay: 1.5, shape: 'circle' as const },
  { id: 5, left: '84%', size: 4.5, drift: -6, duration: 2.8, delay: 0.9, shape: 'diamond' as const },
  { id: 6, left: '34%', size: 3.5, drift: 5, duration: 3.5, delay: 1.9, shape: 'circle' as const },
  { id: 7, left: '66%', size: 4, drift: -5, duration: 3.0, delay: 2.2, shape: 'circle' as const },
];

const BURST_SPECS = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.09;
  const dist = 34 + (i % 4) * 16;
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 10,
    rot: (i % 2 === 0 ? 1 : -1) * (135 + (i % 3) * 55),
    w: i % 3 === 0 ? 7 : i % 3 === 1 ? 5 : 4,
    h: i % 3 === 0 ? 3.5 : i % 3 === 1 ? 5 : 7,
    circle: i % 3 === 1,
    delay: (i % 4) * 0.018,
  };
});

/**
 * Ambient rising floating particles inside an unlocked milestone streak badge card
 * or compact profile badge container.
 */
export function FloatingStreakParticles({
  theme = 'ember',
  compact = false,
  reduceMotion = false,
}: {
  theme?: StreakParticleTheme;
  compact?: boolean;
  reduceMotion?: boolean;
}) {
  if (reduceMotion) return null;
  const colors = PALETTES[theme];
  const specs = compact ? FLOATING_SPECS.slice(0, 5) : FLOATING_SPECS;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
    >
      {specs.map((p, idx) => (
        <motion.span
          key={p.id}
          initial={{ y: compact ? 10 : 18, x: 0, opacity: 0, scale: 0.45 }}
          animate={{
            y: compact ? [10, -20] : [18, -38],
            x: [0, p.drift, -p.drift * 0.6, p.drift * 0.25],
            opacity: [0, 0.85, 0.7, 0],
            scale: [0.45, 1, 0.75, 0.3],
            rotate: p.shape === 'diamond' ? [45, 135, 225] : 0,
          }}
          transition={{
            duration: compact ? p.duration * 0.85 : p.duration,
            delay: p.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
          style={{
            left: p.left,
            bottom: compact ? 2 : 6,
            width: compact ? Math.max(3, p.size - 1) : p.size,
            height: compact ? Math.max(3, p.size - 1) : p.size,
            backgroundColor: colors[idx % colors.length],
            borderRadius: p.shape === 'circle' ? 999 : 1.5,
          }}
          className="absolute block"
        />
      ))}
    </div>
  );
}

/**
 * Celebratory spring-physics radial burst + expanding halo ring fired when a
 * milestone streak badge unlocks or is celebrated.
 */
export function StreakUnlockBurst({
  burstKey,
  theme = 'ember',
  compact = false,
  reduceMotion = false,
}: {
  burstKey: number;
  theme?: StreakParticleTheme;
  compact?: boolean;
  reduceMotion?: boolean;
}) {
  if (reduceMotion || burstKey <= 0) return null;
  const colors = PALETTES[theme];
  const specs = compact ? BURST_SPECS.slice(0, 10) : BURST_SPECS;
  const scaleFactor = compact ? 0.58 : 1;

  return (
    <div
      key={`streak-unlock-burst-${burstKey}`}
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 z-30"
    >
      <motion.span
        initial={{ scale: 0.3, opacity: 0.85 }}
        animate={{ scale: compact ? 2.1 : 2.6, opacity: 0 }}
        transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
        style={{ borderColor: colors[0] }}
        className="absolute -left-5 -top-5 w-10 h-10 rounded-full border-2"
      />
      <motion.span
        initial={{ scale: 0.25, opacity: 0.65 }}
        animate={{ scale: compact ? 2.6 : 3.2, opacity: 0 }}
        transition={{ duration: 0.88, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        style={{ borderColor: colors[2] }}
        className="absolute -left-5 -top-5 w-10 h-10 rounded-full border"
      />
      {specs.map((p, idx) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: p.tx * scaleFactor,
            y: [0, p.ty * scaleFactor, p.ty * scaleFactor + 18 * scaleFactor],
            scale: [0, 1.2, 0.25],
            opacity: [1, 1, 0],
            rotate: p.rot,
          }}
          transition={{ duration: 0.82, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
          style={{
            backgroundColor: colors[idx % colors.length],
            width: p.w * (compact ? 0.8 : 1),
            height: p.h * (compact ? 0.8 : 1),
            borderRadius: p.circle ? 999 : 2,
          }}
          className="absolute block"
        />
      ))}
    </div>
  );
}
