import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Bug,
  Check,
  Code2,
  Compass,
  Flame,
  KeyRound,
  Layers,
  RotateCcw,
  Rocket,
  Server,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import type { EvaluatedMilestone, MilestoneIconKey, MilestoneTone } from '../data/milestones';

const ICON_MAP: Record<MilestoneIconKey, React.ComponentType<{ className?: string }>> = {
  rocket: Rocket,
  flame: Flame,
  code: Code2,
  bug: Bug,
  layers: Layers,
  compass: Compass,
  server: Server,
  shield: ShieldCheck,
  key: KeyRound,
  trophy: Trophy,
  award: Award,
};

const TONE_STYLES: Record<
  MilestoneTone,
  {
    ring: string;
    emblemBg: string;
    emblemBorder: string;
    emblemText: string;
    gradientTop: string;
    palette: string[];
  }
> = {
  emerald: {
    ring: 'border-emerald-400',
    emblemBg: 'bg-emerald-500/15',
    emblemBorder: 'border-emerald-400/50',
    emblemText: 'text-emerald-600 dark:text-emerald-300',
    gradientTop: 'from-emerald-500/18 via-sky-500/8 to-transparent',
    palette: ['#10b981', '#34d399', '#38bdf8', '#f59e0b', '#e54d2e', '#a7f3d0'],
  },
  coral: {
    ring: 'border-[#e54d2e]',
    emblemBg: 'bg-[var(--pri-soft)]',
    emblemBorder: 'border-[var(--pri)]/50',
    emblemText: 'text-[var(--pri-text)]',
    gradientTop: 'from-[#e54d2e]/18 via-amber-500/8 to-transparent',
    palette: ['#e54d2e', '#f97316', '#facc15', '#10b981', '#38bdf8', '#fb7185'],
  },
  sky: {
    ring: 'border-sky-400',
    emblemBg: 'bg-sky-500/15',
    emblemBorder: 'border-sky-400/50',
    emblemText: 'text-sky-700 dark:text-sky-300',
    gradientTop: 'from-sky-500/18 via-indigo-500/8 to-transparent',
    palette: ['#0284c7', '#38bdf8', '#818cf8', '#10b981', '#f59e0b', '#e54d2e'],
  },
  amber: {
    ring: 'border-amber-400',
    emblemBg: 'bg-amber-500/15',
    emblemBorder: 'border-amber-400/55',
    emblemText: 'text-amber-700 dark:text-amber-300',
    gradientTop: 'from-amber-500/20 via-[#e54d2e]/10 to-transparent',
    palette: ['#f59e0b', '#fbbf24', '#10b981', '#e54d2e', '#38bdf8', '#fde68a'],
  },
  indigo: {
    ring: 'border-indigo-400',
    emblemBg: 'bg-indigo-500/15',
    emblemBorder: 'border-indigo-400/50',
    emblemText: 'text-indigo-700 dark:text-indigo-300',
    gradientTop: 'from-indigo-500/18 via-sky-500/10 to-transparent',
    palette: ['#6366f1', '#818cf8', '#38bdf8', '#10b981', '#f59e0b', '#e54d2e'],
  },
};

interface ConfettiPiece {
  id: string;
  stage: 1 | 2 | 3;
  originX: number; // % of stage width
  originY: number; // % of stage height
  dx: number;
  peakY: number;
  endY: number;
  rot: number;
  w: number;
  h: number;
  shape: 'rect' | 'circle' | 'ribbon';
  colorIdx: number;
  delay: number;
  duration: number;
}

// Deterministic 3-stage multi-wave confetti choreography:
// Stage 1 (0.00s): Center radial pop behind the springing emblem
// Stage 2 (0.34s): Dual left + right angled confetti cannons arcing inward & fluttering down
// Stage 3 (0.72s): High-altitude golden/emerald shower finale (especially dramatic for full paths)
const MULTI_STAGE_CONFETTI: ConfettiPiece[] = [
  // Stage 1 — Center radial explosion (24 shards)
  ...Array.from({ length: 24 }, (_, i) => {
    const angle = (i / 24) * Math.PI * 2 + (i % 3) * 0.09;
    const radius = 110 + (i % 5) * 44;
    return {
      id: `s1-${i}`,
      stage: 1 as const,
      originX: 50,
      originY: 36,
      dx: Math.cos(angle) * radius,
      peakY: Math.sin(angle) * radius - 35,
      endY: Math.sin(angle) * radius + 120,
      rot: (i % 2 === 0 ? 1 : -1) * (180 + (i % 5) * 75),
      w: i % 3 === 0 ? 11 : i % 3 === 1 ? 8 : 6,
      h: i % 3 === 0 ? 5 : i % 3 === 1 ? 8 : 14,
      shape: (i % 3 === 0 ? 'rect' : i % 3 === 1 ? 'circle' : 'ribbon') as 'rect' | 'circle' | 'ribbon',
      colorIdx: i % 6,
      delay: (i % 4) * 0.025,
      duration: 1.35 + (i % 3) * 0.14,
    };
  }),
  // Stage 2A — Left cannon volley (16 shards)
  ...Array.from({ length: 16 }, (_, i) => {
    const spread = 120 + (i % 6) * 58;
    const lift = -(160 + (i % 5) * 48);
    return {
      id: `s2l-${i}`,
      stage: 2 as const,
      originX: 8,
      originY: 72,
      dx: spread,
      peakY: lift,
      endY: 160 + (i % 4) * 38,
      rot: 220 + (i % 5) * 90,
      w: i % 2 === 0 ? 10 : 7,
      h: i % 2 === 0 ? 5 : 13,
      shape: (i % 3 === 1 ? 'circle' : i % 2 === 0 ? 'rect' : 'ribbon') as 'rect' | 'circle' | 'ribbon',
      colorIdx: (i + 1) % 6,
      delay: 0.34 + (i % 5) * 0.03,
      duration: 1.5 + (i % 3) * 0.16,
    };
  }),
  // Stage 2B — Right cannon volley (16 shards)
  ...Array.from({ length: 16 }, (_, i) => {
    const spread = -(120 + (i % 6) * 58);
    const lift = -(160 + (i % 5) * 48);
    return {
      id: `s2r-${i}`,
      stage: 2 as const,
      originX: 92,
      originY: 72,
      dx: spread,
      peakY: lift,
      endY: 160 + (i % 4) * 38,
      rot: -(220 + (i % 5) * 90),
      w: i % 2 === 0 ? 10 : 7,
      h: i % 2 === 0 ? 5 : 13,
      shape: (i % 3 === 1 ? 'circle' : i % 2 === 0 ? 'rect' : 'ribbon') as 'rect' | 'circle' | 'ribbon',
      colorIdx: (i + 3) % 6,
      delay: 0.38 + (i % 5) * 0.03,
      duration: 1.5 + (i % 3) * 0.16,
    };
  }),
  // Stage 3 — Top crown cascade finale (22 shards)
  ...Array.from({ length: 22 }, (_, i) => {
    const startX = 10 + ((i * 80) / 21);
    const drift = (i % 2 === 0 ? 1 : -1) * (24 + (i % 4) * 18);
    return {
      id: `s3-${i}`,
      stage: 3 as const,
      originX: startX,
      originY: 4,
      dx: drift,
      peakY: 50 + (i % 4) * 28,
      endY: 360 + (i % 5) * 42,
      rot: (i % 2 === 0 ? 1 : -1) * (260 + (i % 6) * 65),
      w: i % 3 === 0 ? 9 : 7,
      h: i % 3 === 0 ? 5 : 11,
      shape: (i % 4 === 0 ? 'circle' : i % 2 === 0 ? 'rect' : 'ribbon') as 'rect' | 'circle' | 'ribbon',
      colorIdx: (i + 2) % 6,
      delay: 0.72 + (i % 6) * 0.055,
      duration: 1.75 + (i % 3) * 0.18,
    };
  }),
];

interface MilestoneCelebrationModalProps {
  milestone: EvaluatedMilestone | null;
  queueRemaining: number;
  reduceMotion: boolean;
  onDismiss: () => void;
}

export function MilestoneCelebrationModal({
  milestone,
  queueRemaining,
  reduceMotion,
  onDismiss,
}: MilestoneCelebrationModalProps) {
  const [burstKey, setBurstKey] = useState(0);
  const [activeStage, setActiveStage] = useState<1 | 2 | 3>(1);

  useEffect(() => {
    if (!milestone) return;
    setBurstKey((k) => k + 1);
  }, [milestone]);

  // Track visual stage indicator for the 3-stage celebration cadence
  useEffect(() => {
    if (!milestone || reduceMotion) {
      setActiveStage(3);
      return;
    }
    setActiveStage(1);
    const t2 = window.setTimeout(() => setActiveStage(2), 340);
    const t3 = window.setTimeout(() => setActiveStage(3), 720);
    return () => {
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [milestone, burstKey, reduceMotion]);

  useEffect(() => {
    if (!milestone) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [milestone, onDismiss]);

  const isPath = milestone?.kind === 'path';
  const tone = milestone ? TONE_STYLES[milestone.tone] : TONE_STYLES.emerald;
  const Icon = milestone ? ICON_MAP[milestone.icon] : Trophy;

  return (
    <AnimatePresence>
      {milestone && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="milestone-celebration-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        >
          {/* Backdrop */}
          <motion.div
            key="celebration-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onDismiss}
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          {/* Multi-Stage Full-Viewport Confetti Layer */}
          {!reduceMotion && (
            <div
              key={`confetti-stage-${burstKey}`}
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
            >
              {MULTI_STAGE_CONFETTI.map((piece) => {
                // Full path completions fire all 3 stages; badges also fire all 3 stages with crisp scale
                const scaleBoost = isPath ? 1.15 : 1;
                return (
                  <motion.span
                    key={piece.id}
                    initial={{
                      x: 0,
                      y: 0,
                      scale: 0,
                      opacity: 0,
                      rotate: 0,
                    }}
                    animate={{
                      x: [0, piece.dx * 0.72 * scaleBoost, piece.dx * scaleBoost],
                      y: [0, piece.peakY * scaleBoost, piece.endY * scaleBoost],
                      scale: [0, 1.2 * scaleBoost, 0.95, 0.35],
                      opacity: [0, 1, 1, 0],
                      rotate: [0, piece.rot * 0.55, piece.rot],
                    }}
                    transition={{
                      duration: piece.duration,
                      delay: piece.delay,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    style={{
                      left: `${piece.originX}%`,
                      top: `${piece.originY}%`,
                      width: piece.w,
                      height: piece.h,
                      backgroundColor: tone.palette[piece.colorIdx % tone.palette.length],
                      borderRadius: piece.shape === 'circle' ? 999 : piece.shape === 'ribbon' ? 3 : 2,
                    }}
                    className="absolute block shadow-xs"
                  />
                );
              })}
            </div>
          )}

          {/* Spring-Physics Celebration Card */}
          <motion.div
            key={`${milestone.id}-${burstKey}`}
            initial={{ opacity: 0, scale: 0.78, y: 36 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 18 }}
            transition={{
              type: 'spring',
              stiffness: 340,
              damping: 22,
              mass: 0.9,
            }}
            className="relative z-20 w-full max-w-lg surface-card rounded-2xl border-[var(--line-strong)] overflow-hidden shadow-2xl"
          >
            {/* Ambient Top Glow */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b ${tone.gradientTop}`}
            />

            {/* Top Action Row */}
            <div className="relative z-10 flex items-center justify-between px-5 pt-4 text-xs text-[var(--muted)]">
              <div className="flex items-center gap-2 font-medium tabular-nums">
                <span className="font-semibold text-[var(--ink)]">
                  {isPath
                    ? 'Full learning path completed'
                    : milestone.kind === 'module'
                      ? 'Lesson module completed'
                      : 'Milestone badge unlocked'}
                </span>
                {queueRemaining > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-code text-[var(--pri-text)]">+{queueRemaining} more waiting</span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={onDismiss}
                aria-label="Close celebration"
                className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="relative z-10 px-6 sm:px-8 pb-7 pt-5 text-center space-y-5">
              {/* Emblem Stage with Expanding Shockwaves + Floating Code Tokens */}
              <div className="relative mx-auto w-28 h-28 flex items-center justify-center">
                {!reduceMotion && (
                  <>
                    <motion.span
                      key={`halo-1-${burstKey}`}
                      aria-hidden="true"
                      initial={{ scale: 0.55, opacity: 0.75 }}
                      animate={{ scale: 1.95, opacity: 0 }}
                      transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
                      className={`pointer-events-none absolute inset-3 rounded-3xl border-2 ${tone.ring}`}
                    />
                    <motion.span
                      key={`halo-2-${burstKey}`}
                      aria-hidden="true"
                      initial={{ scale: 0.55, opacity: 0.6 }}
                      animate={{ scale: 2.35, opacity: 0 }}
                      transition={{ duration: 1.25, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute inset-3 rounded-3xl border border-[var(--pri)]"
                    />
                    {isPath && (
                      <motion.span
                        key={`halo-3-${burstKey}`}
                        aria-hidden="true"
                        initial={{ scale: 0.6, opacity: 0.5 }}
                        animate={{ scale: 2.7, opacity: 0 }}
                        transition={{ duration: 1.4, delay: 0.52, ease: [0.16, 1, 0.3, 1] }}
                        className="pointer-events-none absolute inset-3 rounded-3xl border border-amber-400"
                      />
                    )}

                    {/* Floating Semantic Tokens radiating from emblem */}
                    {milestone.tokens.map((tok, i) => {
                      const angle = ((i / milestone.tokens.length) * Math.PI * 2) - Math.PI / 2;
                      const dist = 84 + (i % 2) * 28;
                      return (
                        <motion.span
                          key={`${tok}-${burstKey}`}
                          aria-hidden="true"
                          initial={{ x: 0, y: 0, scale: 0.4, opacity: 0 }}
                          animate={{
                            x: Math.cos(angle) * dist,
                            y: [0, Math.sin(angle) * dist - 6, Math.sin(angle) * dist - 18],
                            scale: [0.4, 1.08, 0.96],
                            opacity: [0, 1, 1, 0],
                          }}
                          transition={{
                            duration: 1.55,
                            delay: 0.14 + i * 0.08,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className="pointer-events-none absolute font-code text-[10px] font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--line-strong)] text-[var(--ink)] shadow-xs whitespace-nowrap"
                        >
                          {tok}
                        </motion.span>
                      );
                    })}
                  </>
                )}

                {/* Spring-bouncing Emblem Button (click to replay burst) */}
                <motion.button
                  type="button"
                  onClick={() => setBurstKey((k) => k + 1)}
                  title="Click emblem to replay confetti burst"
                  aria-label="Replay celebratory animation"
                  initial={{ scale: 0.28, rotate: -18, y: 14, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, y: 0, opacity: 1 }}
                  transition={{
                    type: 'spring',
                    stiffness: 380,
                    damping: 15,
                    mass: 0.85,
                    delay: 0.06,
                  }}
                  whileHover={{ scale: 1.08, rotate: 4 }}
                  whileTap={{ scale: 0.92, rotate: -3 }}
                  className={`relative z-10 w-20 h-20 rounded-2xl border-2 ${tone.emblemBg} ${tone.emblemBorder} ${tone.emblemText} flex items-center justify-center shadow-md cursor-pointer`}
                >
                  <Icon className="w-10 h-10" />

                  <motion.span
                    initial={{ scale: 0, rotate: -25 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 18, delay: 0.3 }}
                    className="absolute -bottom-2 -right-2 w-7 h-7 rounded-full bg-[var(--green)] text-white flex items-center justify-center border-2 border-[var(--surface)] shadow-sm"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </motion.span>
                </motion.button>
              </div>

              {/* Staggered Spring Copy */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24, delay: 0.16 }}
                className="space-y-2"
              >
                <div className="text-xs font-medium text-[var(--muted)] tabular-nums">
                  <span>{milestone.requirement}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-code text-[var(--green-dark)] font-semibold">
                    {milestone.current}/{milestone.target}
                    {milestone.target === 100 && milestone.id === 'badge-track-finisher' ? '%' : ''} verified
                  </span>
                </div>

                <h2
                  id="milestone-celebration-title"
                  className="text-2xl font-bold text-[var(--ink)] tracking-tight leading-tight"
                >
                  {milestone.title}
                </h2>

                <p className="text-sm text-[var(--dim)] leading-relaxed max-w-md mx-auto">
                  {milestone.subtitle}
                </p>
              </motion.div>

              {/* Multi-stage burst cadence indicator */}
              {!reduceMotion && (
                <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--muted)] tabular-nums">
                  {[
                    { s: 1 as const, label: 'Shockwave' },
                    { s: 2 as const, label: 'Side cannons' },
                    { s: 3 as const, label: 'Finale shower' },
                  ].map((item, idx) => (
                    <React.Fragment key={item.s}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span
                        className={`transition-colors duration-200 ${
                          activeStage >= item.s ? 'text-[var(--ink)] font-semibold' : 'text-[var(--muted)]'
                        }`}
                      >
                        {item.label}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              )}

              {/* Action Controls */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 24, delay: 0.28 }}
                className="flex flex-wrap items-center justify-center gap-3 pt-1"
              >
                <motion.button
                  type="button"
                  whileHover={{ y: -1.5, scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  onClick={() => setBurstKey((k) => k + 1)}
                  className="btn-flat text-xs px-4 py-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Replay burst
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ y: -1.5, scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  onClick={onDismiss}
                  className="btn-primary text-xs px-5 py-2.5"
                >
                  {queueRemaining > 0 ? 'Next milestone' : 'Keep building'}
                </motion.button>
              </motion.div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
