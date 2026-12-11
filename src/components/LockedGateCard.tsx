import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Compass, Lock, Unlock } from 'lucide-react';
import type { UnlockState } from '../lib/progression';

interface LockedGateCardProps {
  title: string;
  subtitle?: string;
  unlock: UnlockState;
  compact?: boolean;
  onPrimaryAction: () => void;
  onUnlockFreeExplore: () => void;
}

/**
 * Calm, beginner-friendly Prerequisite Gate card.
 * Never leaves the learner at a dead end: shows exact unlock criteria, progress,
 * a 1-click button to jump directly to the prerequisite lesson, and a subtle
 * Free Explore toggle for experienced developers.
 */
export function LockedGateCard({
  title,
  subtitle,
  unlock,
  compact = false,
  onPrimaryAction,
  onUnlockFreeExplore,
}: LockedGateCardProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className={`surface-card rounded-2xl border-[var(--line)] bg-[var(--surface)] ${
        compact ? 'p-5' : 'p-6 lg:p-8'
      }`}
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4 min-w-0 flex-1">
          <div className="w-11 h-11 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-[var(--muted)] flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>

          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
              <span className="font-semibold text-[var(--ink)]">Guided sequence lock</span>
              {unlock.progressLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-code font-semibold text-[var(--pri-text)]">
                    {unlock.progressLabel}
                  </span>
                </>
              )}
            </div>

            <h2
              className={`${
                compact ? 'text-base' : 'text-xl lg:text-2xl'
              } font-bold text-[var(--ink)] tracking-tight`}
            >
              {title}
            </h2>

            {subtitle && (
              <p className="text-xs text-[var(--muted)] leading-relaxed">{subtitle}</p>
            )}

            {unlock.reason && (
              <p className="text-xs sm:text-[13px] text-[var(--dim)] leading-relaxed max-w-xl">
                {unlock.reason}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-stretch sm:items-end gap-2 shrink-0">
          <motion.button
            type="button"
            whileHover={{ y: -1.5, scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 26 }}
            onClick={onPrimaryAction}
            className="btn-primary text-xs sm:text-[13px] px-4 py-2.5 whitespace-nowrap"
          >
            <Compass className="w-4 h-4" />
            {unlock.actionLabel || 'Start prerequisite'}
            <ArrowRight className="w-3.5 h-3.5" />
          </motion.button>

          <button
            type="button"
            onClick={onUnlockFreeExplore}
            className="inline-flex items-center justify-center sm:justify-end gap-1.5 text-[11.5px] font-medium text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer py-0.5"
          >
            <Unlock className="w-3 h-3" />
            Already experienced? Switch to Free Explore
          </button>
        </div>
      </div>
    </motion.section>
  );
}
