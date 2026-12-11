import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Flame,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import type { EvaluatedMilestone } from '../data/milestones';
import {
  HABIT_LOG_EVENT,
  getHabitStreakSummary,
  getPastDateKeys,
  loadDailyHabitState,
  recordDailyCodingActivity,
  setDailyHabitGoal,
  toLocalDateKey,
  type DailyHabitState,
} from '../lib/habitTracker';
import { FloatingStreakParticles, StreakUnlockBurst } from './StreakBadgeParticles';

const SPRING_ENTRANCE = { type: 'spring' as const, stiffness: 300, damping: 24, mass: 0.85 };
const SPRING_SNAPPY = { type: 'spring' as const, stiffness: 430, damping: 25, mass: 0.72 };
const SPRING_BOUNCY = { type: 'spring' as const, stiffness: 360, damping: 16, mass: 0.78 };

const BUTTON_BURST_PARTICLES = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * Math.PI * 2 + (i % 3) * 0.08;
  const dist = 46 + (i % 4) * 20;
  const colors = ['#e54d2e', '#f59e0b', '#10b981', '#38bdf8', '#34d399', '#fb7185'];
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 14,
    rot: (i % 2 === 0 ? 1 : -1) * (150 + (i % 4) * 45),
    w: i % 3 === 0 ? 8 : i % 3 === 1 ? 6 : 5,
    h: i % 3 === 0 ? 4 : i % 3 === 1 ? 6 : 9,
    shape: i % 3 === 1 ? 'circle' : 'rect',
    color: colors[i % colors.length],
    delay: (i % 4) * 0.022,
  };
});

const CELL_BURST_PARTICLES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const dist = 24 + (i % 3) * 12;
  const colors = ['#10b981', '#34d399', '#38bdf8', '#f59e0b', '#e54d2e'];
  return {
    id: i,
    tx: Math.cos(angle) * dist,
    ty: Math.sin(angle) * dist - 8,
    rot: (i % 2 === 0 ? 1 : -1) * 140,
    color: colors[i % colors.length],
    delay: (i % 3) * 0.02,
  };
});

interface DailyHabitStreakWidgetProps {
  sevenDayMilestone?: EvaluatedMilestone;
  thirtyDayMilestone?: EvaluatedMilestone;
  onCelebrateMilestone?: (milestone: EvaluatedMilestone) => void;
}

export function DailyHabitStreakWidget({
  sevenDayMilestone,
  thirtyDayMilestone,
  onCelebrateMilestone,
}: DailyHabitStreakWidgetProps) {
  const { progress, reduceMotion } = useProgress();
  const [habitState, setHabitState] = useState<DailyHabitState>(loadDailyHabitState);
  const [checkInBurstKey, setCheckInBurstKey] = useState(0);
  const [goalBurstKey, setGoalBurstKey] = useState(0);
  const [sevenUnlockBurstKey, setSevenUnlockBurstKey] = useState(0);
  const [thirtyUnlockBurstKey, setThirtyUnlockBurstKey] = useState(0);
  const [floatingFeedback, setFloatingFeedback] = useState<{ id: number; text: string } | null>(null);
  const prevSevenUnlockedRef = useRef<boolean | null>(null);
  const prevThirtyUnlockedRef = useRef<boolean | null>(null);

  useEffect(() => {
    const sync = () => {
      setHabitState(loadDailyHabitState());
    };
    window.addEventListener(HABIT_LOG_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(HABIT_LOG_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (!floatingFeedback) return;
    const t = window.setTimeout(() => setFloatingFeedback(null), 1500);
    return () => window.clearTimeout(t);
  }, [floatingFeedback]);

  const summary = useMemo(
    () => getHabitStreakSummary(habitState, progress.streak),
    [habitState, progress.streak]
  );

  // Detect live unlock transitions for 7-day and 30-day streak milestone badges
  useEffect(() => {
    if (prevSevenUnlockedRef.current === false && summary.sevenDayUnlocked) {
      setSevenUnlockBurstKey((k) => k + 1);
    }
    prevSevenUnlockedRef.current = summary.sevenDayUnlocked;

    if (prevThirtyUnlockedRef.current === false && summary.thirtyDayUnlocked) {
      setThirtyUnlockBurstKey((k) => k + 1);
    }
    prevThirtyUnlockedRef.current = summary.thirtyDayUnlocked;
  }, [summary.sevenDayUnlocked, summary.thirtyDayUnlocked]);

  const last30Keys = useMemo(() => getPastDateKeys(30), []);
  const todayKey = toLocalDateKey();

  const handleLogToday = () => {
    const updated = recordDailyCodingActivity();
    setHabitState(updated);
    const nextKey = checkInBurstKey + 1;
    setCheckInBurstKey(nextKey);
    const nextSummary = getHabitStreakSummary(updated, progress.streak);
    setFloatingFeedback({
      id: Date.now(),
      text:
        nextSummary.todayCount === updated.dailyGoal
          ? 'Daily goal reached!'
          : `+1 session (${nextSummary.todayCount}/${updated.dailyGoal})`,
    });
  };

  const handleGoalChange = (goal: number) => {
    if (goal === habitState.dailyGoal) return;
    const updated = setDailyHabitGoal(goal);
    setHabitState(updated);
    setGoalBurstKey((k) => k + 1);
  };

  const sevenDayProgress = Math.min(7, Math.max(summary.currentDayStreak, summary.sevenDayUnlocked ? 7 : 0));
  const thirtyDayProgress = Math.min(30, Math.max(summary.currentDayStreak, summary.thirtyDayUnlocked ? 30 : 0));

  const formatShortDate = (isoKey: string): string => {
    const dt = new Date(`${isoKey}T00:00:00`);
    return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={SPRING_ENTRANCE}
      className="surface-card rounded-2xl p-5 lg:p-6 space-y-5 relative overflow-hidden"
    >
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ ...SPRING_ENTRANCE, delay: 0.05 }}
          className="space-y-1 relative"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--pri-text)]">
              <motion.span
                key={`flame-${summary.todayCount}-${checkInBurstKey}`}
                initial={reduceMotion ? false : { scale: 0.65, rotate: -14 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={SPRING_BOUNCY}
                className="inline-flex"
              >
                <Flame className="w-3.5 h-3.5" />
              </motion.span>
              Daily Coding Habit Tracker
            </span>
            <span aria-hidden="true">·</span>
            <span>{summary.activeDaysLast30}/30 active days</span>
            <span aria-hidden="true">·</span>
            <span>Best streak: {summary.longestStreak}d</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <motion.h2
              key={`streak-heading-${summary.currentDayStreak}-${summary.todayCount}`}
              initial={reduceMotion ? false : { scale: 0.94, opacity: 0.7 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={SPRING_BOUNCY}
              className="text-base font-bold text-[var(--ink)] tracking-tight"
            >
              {summary.currentDayStreak > 0
                ? `${summary.currentDayStreak}-day coding streak active`
                : 'Build a daily coding habit'}
            </motion.h2>

            <AnimatePresence>
              {floatingFeedback && (
                <motion.span
                  key={floatingFeedback.id}
                  initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.8 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.9 }}
                  transition={SPRING_BOUNCY}
                  className="text-xs font-code font-semibold text-[var(--green-dark)]"
                >
                  {floatingFeedback.text}
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <p className="text-xs text-[var(--dim)] leading-relaxed max-w-2xl">
            Finishing any lesson, lab, or daily check-in extends your daily streak. Hit 7-day and
            30-day streaks to unlock celebratory habit milestone rewards.
          </p>
        </motion.div>

        <motion.div
          initial={reduceMotion ? false : { opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ ...SPRING_ENTRANCE, delay: 0.08 }}
          className="flex flex-wrap items-center gap-2.5 shrink-0"
        >
          {/* Daily target segmented selector with gliding spring pill + micro-burst */}
          <div className="relative">
            {!reduceMotion && goalBurstKey > 0 && (
              <div
                key={`goal-burst-${goalBurstKey}`}
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 z-20"
              >
                {CELL_BURST_PARTICLES.slice(0, 8).map((p) => (
                  <motion.span
                    key={p.id}
                    initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                    animate={{
                      x: p.tx * 0.9,
                      y: [0, p.ty * 0.85, p.ty * 0.85 + 10],
                      scale: [0, 1, 0.2],
                      opacity: [1, 1, 0],
                    }}
                    transition={{ duration: 0.52, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
                    style={{ backgroundColor: p.color }}
                    className="absolute w-1.5 h-1.5 rounded-full"
                  />
                ))}
              </div>
            )}

            <div
              role="group"
              aria-label="Daily coding session target"
              className="inline-flex items-center p-0.5 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] text-[11px]"
            >
              <span className="px-2 text-[var(--muted)] font-medium">Goal:</span>
              {[1, 2, 3].map((g) => {
                const active = habitState.dailyGoal === g;
                return (
                  <button
                    key={g}
                    type="button"
                    onClick={() => handleGoalChange(g)}
                    className={`relative px-2 py-1 rounded-md font-code font-semibold transition-colors cursor-pointer ${
                      active ? 'text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="habitGoalActivePill"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-md bg-[var(--surface)] border border-[var(--line-subtle)] shadow-xs"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{g}/d</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative">
            {!reduceMotion && checkInBurstKey > 0 && (
              <>
                <motion.span
                  key={`btn-halo-${checkInBurstKey}`}
                  aria-hidden="true"
                  initial={{ scale: 0.65, opacity: 0.75 }}
                  animate={{ scale: 1.55, opacity: 0 }}
                  transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute inset-0 rounded-xl border-2 border-[var(--green)] z-10"
                />
                <div
                  key={`checkin-burst-${checkInBurstKey}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 z-20"
                >
                  {BUTTON_BURST_PARTICLES.map((p) => (
                    <motion.span
                      key={p.id}
                      initial={{ x: 0, y: 0, scale: 0, opacity: 1, rotate: 0 }}
                      animate={{
                        x: p.tx,
                        y: [0, p.ty, p.ty + 22],
                        scale: [0, 1.2, 0.2],
                        opacity: [1, 1, 0],
                        rotate: p.rot,
                      }}
                      transition={{ duration: 0.85, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
                      style={{
                        backgroundColor: p.color,
                        width: p.w,
                        height: p.h,
                        borderRadius: p.shape === 'circle' ? 999 : 2,
                      }}
                      className="absolute block"
                    />
                  ))}
                </div>
              </>
            )}

            <motion.button
              type="button"
              whileHover={{ y: -2, scale: 1.03 }}
              whileTap={{ scale: 0.94 }}
              transition={SPRING_SNAPPY}
              onClick={handleLogToday}
              className={
                summary.todayGoalMet
                  ? 'btn-flat text-xs px-3.5 py-2 border-[var(--green)]/45 bg-[var(--green-soft)] text-[var(--green-dark)] whitespace-nowrap'
                  : 'btn-primary text-xs px-3.5 py-2 whitespace-nowrap'
              }
            >
              {summary.todayGoalMet ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Logged today ({summary.todayCount}/{habitState.dailyGoal})
                </>
              ) : (
                <>
                  <Calendar className="w-3.5 h-3.5" />
                  Log today’s session
                </>
              )}
            </motion.button>
          </div>
        </motion.div>
      </div>

      {/* 30-Day Activity Heatmap Strip with Spring Wave Entrance & Today Cell Particle Burst */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-[var(--muted)] tabular-nums">
          <span>Last 30 days ({formatShortDate(last30Keys[0])} – Today)</span>
          <motion.span
            key={`today-ratio-${summary.todayCount}-${habitState.dailyGoal}`}
            initial={reduceMotion ? false : { scale: 1.2, opacity: 0.6 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={SPRING_BOUNCY}
            className="font-code font-semibold text-[var(--ink)]"
          >
            Today: {summary.todayCount}/{habitState.dailyGoal} session
            {habitState.dailyGoal === 1 ? '' : 's'}
          </motion.span>
        </div>

        <div className="grid grid-cols-10 sm:grid-cols-[repeat(15,minmax(0,1fr))] lg:grid-cols-[repeat(30,minmax(0,1fr))] gap-1.5">
          {last30Keys.map((key, idx) => {
            const count = habitState.activeDates[key] ?? 0;
            const isToday = key === todayKey;
            const metGoal = count >= habitState.dailyGoal;
            const partial = count > 0 && !metGoal;

            return (
              <motion.div
                key={isToday ? `${key}-${checkInBurstKey}` : key}
                initial={
                  reduceMotion
                    ? false
                    : isToday && checkInBurstKey > 0
                      ? { scale: 0.55, rotate: -10 }
                      : { scale: 0.7, opacity: 0, y: 6 }
                }
                animate={{ scale: 1, opacity: 1, y: 0, rotate: 0 }}
                transition={
                  isToday && checkInBurstKey > 0
                    ? SPRING_BOUNCY
                    : { delay: Math.min(idx * 0.012, 0.28), ...SPRING_SNAPPY }
                }
                whileHover={reduceMotion ? undefined : { scale: 1.15, y: -2 }}
                title={`${formatShortDate(key)}: ${count} coding session${count === 1 ? '' : 's'}`}
                className={`relative h-7 rounded-md border flex items-center justify-center text-[10px] font-code tabular-nums transition-colors ${
                  metGoal
                    ? 'bg-[var(--green)] border-[var(--green-dark)]/30 text-white font-semibold'
                    : partial
                      ? 'bg-[var(--green-soft)] border-[var(--green)]/45 text-[var(--green-dark)] font-semibold'
                      : isToday
                        ? 'bg-[var(--pri-soft)]/60 border-[var(--pri)]/50 text-[var(--pri-text)] font-semibold'
                        : 'bg-[var(--surface-2)] border-[var(--line-subtle)] text-[var(--muted)]'
                }`}
              >
                {isToday && !reduceMotion && checkInBurstKey > 0 && (
                  <>
                    <motion.span
                      key={`today-halo-${checkInBurstKey}`}
                      aria-hidden="true"
                      initial={{ scale: 0.8, opacity: 0.85 }}
                      animate={{ scale: 2.2, opacity: 0 }}
                      transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                      className="pointer-events-none absolute inset-0 rounded-md border-2 border-[var(--green)]"
                    />
                    <span
                      key={`today-sparks-${checkInBurstKey}`}
                      aria-hidden="true"
                      className="pointer-events-none absolute left-1/2 top-1/2 z-20"
                    >
                      {CELL_BURST_PARTICLES.map((p) => (
                        <motion.span
                          key={p.id}
                          initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                          animate={{
                            x: p.tx,
                            y: [0, p.ty, p.ty + 12],
                            scale: [0, 1.1, 0.2],
                            opacity: [1, 1, 0],
                            rotate: p.rot,
                          }}
                          transition={{ duration: 0.68, delay: p.delay, ease: [0.16, 1, 0.3, 1] }}
                          style={{ backgroundColor: p.color }}
                          className="absolute w-1.5 h-1.5 rounded-xs"
                        />
                      ))}
                    </span>
                  </>
                )}

                {metGoal ? (
                  <Check className="w-3 h-3 stroke-[3]" />
                ) : count > 0 ? (
                  count
                ) : isToday ? (
                  '•'
                ) : (
                  ''
                )}
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* 7-Day & 30-Day Streak Milestone Rewards with Celebratory Spring Physics & Floating Particles */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
        {/* 7-Day Habit Reward */}
        <motion.div
          key={`7d-card-${summary.sevenDayUnlocked ? 'unlocked' : 'locked'}-${sevenUnlockBurstKey}`}
          initial={
            reduceMotion
              ? false
              : sevenUnlockBurstKey > 0
                ? { opacity: 0.85, scale: 0.84, y: 12, rotate: -2 }
                : { opacity: 0, y: 14, scale: 0.96 }
          }
          animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
          transition={
            sevenUnlockBurstKey > 0
              ? SPRING_BOUNCY
              : { ...SPRING_ENTRANCE, delay: 0.12 }
          }
          whileHover={reduceMotion ? undefined : { y: -2.5, scale: 1.01 }}
          className={`relative overflow-hidden rounded-xl border p-4 flex flex-col justify-between gap-3 ${
            summary.sevenDayUnlocked
              ? 'border-[var(--pri)]/45 bg-gradient-to-br from-[var(--surface)] to-[var(--pri-soft)]/55'
              : 'border-[var(--line)] bg-[var(--surface-2)]/60'
          }`}
        >
          {summary.sevenDayUnlocked && (
            <FloatingStreakParticles theme="ember" reduceMotion={reduceMotion} />
          )}

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="relative shrink-0">
                <StreakUnlockBurst
                  burstKey={sevenUnlockBurstKey}
                  theme="ember"
                  reduceMotion={reduceMotion}
                />
                <motion.button
                  type="button"
                  key={`7d-icon-${sevenDayProgress}-${sevenUnlockBurstKey}`}
                  initial={
                    reduceMotion
                      ? false
                      : summary.sevenDayUnlocked
                        ? { scale: 0.55, rotate: -18 }
                        : { scale: 0.85 }
                  }
                  animate={{ scale: 1, rotate: 0 }}
                  whileHover={
                    summary.sevenDayUnlocked && !reduceMotion
                      ? { scale: 1.12, rotate: [0, -6, 6, 0] }
                      : undefined
                  }
                  whileTap={summary.sevenDayUnlocked ? { scale: 0.9 } : undefined}
                  transition={SPRING_BOUNCY}
                  onClick={() => {
                    if (summary.sevenDayUnlocked) {
                      setSevenUnlockBurstKey((k) => k + 1);
                    }
                  }}
                  aria-label="7-Day Coding Habit badge emblem"
                  title={summary.sevenDayUnlocked ? 'Tap for celebratory burst' : '7-Day Coding Habit badge'}
                  className={`relative z-10 w-10 h-10 rounded-xl border flex items-center justify-center ${
                    summary.sevenDayUnlocked
                      ? 'bg-[var(--pri-soft)] border-[var(--pri)]/45 text-[var(--pri-text)] cursor-pointer shadow-xs'
                      : 'bg-[var(--surface)] border-[var(--line)] text-[var(--muted)] cursor-default'
                  }`}
                >
                  <Flame className="w-5 h-5" />
                </motion.button>
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                  <span>7-Day Coding Habit Reward</span>
                  {summary.sevenDayUnlocked && (
                    <motion.span
                      initial={reduceMotion ? false : { scale: 0, rotate: -20 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ ...SPRING_BOUNCY, delay: 0.08 }}
                      className="inline-flex text-[var(--pri)]"
                    >
                      <Sparkles className="w-3 h-3" />
                    </motion.span>
                  )}
                </div>
                <div className="text-[11px] text-[var(--dim)] leading-snug">
                  Code 7 days in a row to lock in your weekly developer rhythm.
                </div>
              </div>
            </div>

            <span
              className={`text-xs font-code font-semibold tabular-nums shrink-0 ${
                summary.sevenDayUnlocked ? 'text-[var(--green-dark)]' : 'text-[var(--muted)]'
              }`}
            >
              {sevenDayProgress}/7d
            </span>
          </div>

          <div className="relative z-10 space-y-2">
            <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.round((sevenDayProgress / 7) * 100)}%` }}
                transition={SPRING_BOUNCY}
                className="h-full rounded-full progress-fill-live"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
              <span>
                {summary.sevenDayUnlocked
                  ? 'Reward unlocked · Weekly Builder badge'
                  : `${Math.max(0, 7 - sevenDayProgress)} more day${7 - sevenDayProgress === 1 ? '' : 's'} to unlock`}
              </span>
              {summary.sevenDayUnlocked && sevenDayMilestone && onCelebrateMilestone && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.94 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => {
                    setSevenUnlockBurstKey((k) => k + 1);
                    onCelebrateMilestone(sevenDayMilestone);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--pri-text)] hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  Celebrate
                </motion.button>
              )}
            </div>
          </div>
        </motion.div>

        {/* 30-Day Iron Coder Reward */}
        <motion.div
          key={`30d-card-${summary.thirtyDayUnlocked ? 'unlocked' : 'locked'}-${thirtyUnlockBurstKey}`}
          initial={
            reduceMotion
              ? false
              : thirtyUnlockBurstKey > 0
                ? { opacity: 0.85, scale: 0.84, y: 12, rotate: 2 }
                : { opacity: 0, y: 14, scale: 0.96 }
          }
          animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
          transition={
            thirtyUnlockBurstKey > 0
              ? SPRING_BOUNCY
              : { ...SPRING_ENTRANCE, delay: 0.18 }
          }
          whileHover={reduceMotion ? undefined : { y: -2.5, scale: 1.01 }}
          className={`relative overflow-hidden rounded-xl border p-4 flex flex-col justify-between gap-3 ${
            summary.thirtyDayUnlocked
              ? 'border-amber-500/45 bg-gradient-to-br from-[var(--surface)] to-amber-500/14'
              : 'border-[var(--line)] bg-[var(--surface-2)]/60'
          }`}
        >
          {summary.thirtyDayUnlocked && (
            <FloatingStreakParticles theme="gold" reduceMotion={reduceMotion} />
          )}

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="relative shrink-0">
                <StreakUnlockBurst
                  burstKey={thirtyUnlockBurstKey}
                  theme="gold"
                  reduceMotion={reduceMotion}
                />
                <motion.button
                  type="button"
                  key={`30d-icon-${thirtyDayProgress}-${thirtyUnlockBurstKey}`}
                  initial={
                    reduceMotion
                      ? false
                      : summary.thirtyDayUnlocked
                        ? { scale: 0.55, rotate: 18 }
                        : { scale: 0.85 }
                  }
                  animate={{ scale: 1, rotate: 0 }}
                  whileHover={
                    summary.thirtyDayUnlocked && !reduceMotion
                      ? { scale: 1.12, rotate: [0, 6, -6, 0] }
                      : undefined
                  }
                  whileTap={summary.thirtyDayUnlocked ? { scale: 0.9 } : undefined}
                  transition={SPRING_BOUNCY}
                  onClick={() => {
                    if (summary.thirtyDayUnlocked) {
                      setThirtyUnlockBurstKey((k) => k + 1);
                    }
                  }}
                  aria-label="30-Day Master Builder badge emblem"
                  title={summary.thirtyDayUnlocked ? 'Tap for celebratory burst' : '30-Day Master Builder badge'}
                  className={`relative z-10 w-10 h-10 rounded-xl border flex items-center justify-center ${
                    summary.thirtyDayUnlocked
                      ? 'bg-amber-500/15 border-amber-500/45 text-amber-600 dark:text-amber-300 cursor-pointer shadow-xs'
                      : 'bg-[var(--surface)] border-[var(--line)] text-[var(--muted)] cursor-default'
                  }`}
                >
                  {summary.thirtyDayUnlocked ? (
                    <Trophy className="w-5 h-5" />
                  ) : (
                    <Award className="w-5 h-5" />
                  )}
                </motion.button>
              </div>
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                  <span>30-Day Master Builder Reward</span>
                  {summary.thirtyDayUnlocked && (
                    <motion.span
                      initial={reduceMotion ? false : { scale: 0, rotate: 20 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ ...SPRING_BOUNCY, delay: 0.1 }}
                      className="inline-flex text-amber-500"
                    >
                      <Sparkles className="w-3 h-3" />
                    </motion.span>
                  )}
                </div>
                <div className="text-[11px] text-[var(--dim)] leading-snug">
                  Sustain a full 30-day streak to earn the gold Iron Coder distinction.
                </div>
              </div>
            </div>

            <span
              className={`text-xs font-code font-semibold tabular-nums shrink-0 ${
                summary.thirtyDayUnlocked
                  ? 'text-amber-600 dark:text-amber-300'
                  : 'text-[var(--muted)]'
              }`}
            >
              {thirtyDayProgress}/30d
            </span>
          </div>

          <div className="relative z-10 space-y-2">
            <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${Math.round((thirtyDayProgress / 30) * 100)}%` }}
                transition={SPRING_BOUNCY}
                className="h-full rounded-full progress-fill-live"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
              <span>
                {summary.thirtyDayUnlocked
                  ? 'Reward unlocked · Gold Master Builder trophy'
                  : `${Math.max(0, 30 - thirtyDayProgress)} more day${30 - thirtyDayProgress === 1 ? '' : 's'} to unlock`}
              </span>
              {summary.thirtyDayUnlocked && thirtyDayMilestone && onCelebrateMilestone && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.94 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => {
                    setThirtyUnlockBurstKey((k) => k + 1);
                    onCelebrateMilestone(thirtyDayMilestone);
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  Celebrate
                </motion.button>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </motion.section>
  );
}
