import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Bug,
  Cloud,
  CloudOff,
  Code2,
  Compass,
  Cpu,
  Flame,
  FolderKanban,
  Globe,
  Layers,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  RefreshCw,
  Server,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Trophy,
  Wrench,
} from 'lucide-react';
import { COURSE_GROUPS, COURSES } from '../data/curriculumMeta';
import { ALL_LESSONS, LESSONS_BY_COURSE } from '../data/lessons';
import { SECURITY_CHALLENGES } from '../data/securityQuizData';
import { useProgress } from '../context/ProgressContext';
import {
  HABIT_LOG_EVENT,
  getHabitStreakSummary,
  loadDailyHabitState,
  type DailyHabitState,
} from '../lib/habitTracker';
import { formatRelativeTime, type LastActivityRecord } from '../lib/lastActivity';
import { getTabUnlockState } from '../lib/progression';
import type { CourseId, TabId } from '../types/course';
import { SECURITY_AUDIT_EVENT, loadSecurityAuditStats } from './SecurityAuditModule';
import { FloatingStreakParticles, StreakUnlockBurst } from './StreakBadgeParticles';
import {
  EASTER_EGG_RANKS,
  EASTER_EGG_VARIETIES,
  MORPH_GLYPHS,
  getEasterEggRank,
  type EasterEggEvent,
} from './EasterEggOverlay';

const EGG_SEEN_KEY = 'learn_to_code_egg_seen_v1';
const SIDEBAR_COLLAPSED_KEY = 'learn_to_code_sidebar_collapsed_v1';

function loadInitialCollapsed(): boolean {
  try {
    const saved = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
    if (saved === '1') return true;
    if (saved === '0') return false;
  } catch {
    // ignore storage errors
  }
  return typeof window !== 'undefined' ? window.innerWidth < 1024 : false;
}

function loadSeenEggIds(): Set<string> {
  try {
    const raw = localStorage.getItem(EGG_SEEN_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveSeenEggIds(seen: Set<string>): void {
  try {
    localStorage.setItem(EGG_SEEN_KEY, JSON.stringify([...seen]));
  } catch {
    // ignore storage errors
  }
}

const COURSE_ICONS: Record<CourseId, React.ComponentType<{ className?: string }>> = {
  python: Code2,
  devtools: Wrench,
  web: Globe,
  js: Terminal,
  react: Layers,
  backend: Server,
  mobile: Smartphone,
  ai: Cpu,
  bughunt: Bug,
  projects: FolderKanban,
};

interface SidebarProps {
  activeTab: TabId;
  lastActivity: LastActivityRecord | null;
  onSelectTab: (tab: TabId) => void;
  onContinueLastActivity: () => void;
  onOpenSettings: () => void;
  onEasterEggTrigger: (ev: EasterEggEvent) => void;
}

export function Sidebar({
  activeTab,
  lastActivity,
  onSelectTab,
  onContinueLastActivity,
  onOpenSettings,
  onEasterEggTrigger,
}: SidebarProps) {
  const { progress, user, syncStatus, reduceMotion, guidedMode, signIn, triggerEasterEggClick } = useProgress();
  const [collapsed, setCollapsed] = useState<boolean>(loadInitialCollapsed);
  const [secCleared, setSecCleared] = useState<number>(() => loadSecurityAuditStats().clearedIds.length);
  const [habitState, setHabitState] = useState<DailyHabitState>(loadDailyHabitState);
  const [profileBadgeBurstKey, setProfileBadgeBurstKey] = useState(0);
  const [eggClass, setEggClass] = useState('');
  const [morphGlyph, setMorphGlyph] = useState<string | null>(null);
  const [sparkToken, setSparkToken] = useState<{ id: number; text: string } | null>(null);
  const prevUnlockedStreakCountRef = useRef<number | null>(null);

  useEffect(() => {
    const syncSec = () => setSecCleared(loadSecurityAuditStats().clearedIds.length);
    const syncHabit = () => setHabitState(loadDailyHabitState());
    window.addEventListener(SECURITY_AUDIT_EVENT, syncSec);
    window.addEventListener(HABIT_LOG_EVENT, syncHabit);
    window.addEventListener('storage', syncSec);
    window.addEventListener('storage', syncHabit);
    return () => {
      window.removeEventListener(SECURITY_AUDIT_EVENT, syncSec);
      window.removeEventListener(HABIT_LOG_EVENT, syncHabit);
      window.removeEventListener('storage', syncSec);
      window.removeEventListener('storage', syncHabit);
    };
  }, []);

  const habitSummary = getHabitStreakSummary(habitState, progress.streak);
  const unlockedStreakBadges = [
    ...(progress.streak >= 3 || habitSummary.currentDayStreak >= 3
      ? [{ id: '3d', label: '3d', title: 'Momentum Builder (3+ Streak)', theme: 'ember' as const }]
      : []),
    ...(habitSummary.sevenDayUnlocked
      ? [{ id: '7d', label: '7d', title: '7-Day Habit Builder Unlocked', theme: 'ember' as const }]
      : []),
    ...(habitSummary.thirtyDayUnlocked
      ? [{ id: '30d', label: '30d', title: '30-Day Master Builder Unlocked', theme: 'gold' as const }]
      : []),
  ];

  useEffect(() => {
    if (
      prevUnlockedStreakCountRef.current !== null &&
      unlockedStreakBadges.length > prevUnlockedStreakCountRef.current
    ) {
      setProfileBadgeBurstKey((k) => k + 1);
    }
    prevUnlockedStreakCountRef.current = unlockedStreakBadges.length;
  }, [unlockedStreakBadges.length]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const bagRef = useRef<number[]>([]);
  const lastVarietyIdxRef = useRef<number>(-1);
  const lastAnimIdxRef = useRef<number>(-1);
  const seenIdsRef = useRef<Set<string>>(loadSeenEggIds());
  const eventCounterRef = useRef<number>(0);
  const morphTimerRef = useRef<number | null>(null);
  const sparkTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (morphTimerRef.current !== null) window.clearTimeout(morphTimerRef.current);
      if (sparkTimerRef.current !== null) window.clearTimeout(sparkTimerRef.current);
    };
  }, []);

  const doneSet = new Set(progress.done);
  const totalLessons = ALL_LESSONS.length;
  const totalDone = progress.done.length;
  const bookmarkCount = progress.bookmarks.length;
  const currentRank = getEasterEggRank(progress.easterEggClicks);

  const pickNextVarietyIndex = (): number => {
    if (bagRef.current.length === 0) {
      const indices = EASTER_EGG_VARIETIES.map((_, idx) => idx);
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      if (indices.length > 1 && indices[indices.length - 1] === lastVarietyIdxRef.current) {
        [indices[0], indices[indices.length - 1]] = [indices[indices.length - 1], indices[0]];
      }
      bagRef.current = indices;
    }
    const nextIdx = bagRef.current.pop() ?? 0;
    lastVarietyIdxRef.current = nextIdx;
    return nextIdx;
  };

  const handleLogoClick = () => {
    const { clicks } = triggerEasterEggClick();
    const varietyIdx = pickNextVarietyIndex();
    const variety = EASTER_EGG_VARIETIES[varietyIdx];

    // Pick a distinct logo animation (0..9), avoiding immediate repeat
    let animIdx = variety.logoAnim;
    if (animIdx === lastAnimIdxRef.current) {
      const alt = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => n !== lastAnimIdxRef.current);
      animIdx = alt[Math.floor(Math.random() * alt.length)];
    }
    lastAnimIdxRef.current = animIdx;

    if (!reduceMotion) {
      setEggClass('');
      requestAnimationFrame(() => {
        setEggClass(`egg-${animIdx}`);
      });
    }

    // Briefly morph the </> glyph inside the logo badge
    const glyph =
      variety.morphGlyph ?? MORPH_GLYPHS[Math.floor(Math.random() * MORPH_GLYPHS.length)];
    setMorphGlyph(glyph);
    if (morphTimerRef.current !== null) window.clearTimeout(morphTimerRef.current);
    morphTimerRef.current = window.setTimeout(() => setMorphGlyph(null), 1300);

    // Emit a crisp floating code token beside the logo
    eventCounterRef.current += 1;
    const evId = eventCounterRef.current;
    if (!reduceMotion) {
      setSparkToken({ id: evId, text: glyph });
      if (sparkTimerRef.current !== null) window.clearTimeout(sparkTimerRef.current);
      sparkTimerRef.current = window.setTimeout(() => setSparkToken(null), 850);
    }

    // Track collectible discovery progress
    seenIdsRef.current.add(variety.id);
    saveSeenEggIds(seenIdsRef.current);

    const rankAfter = getEasterEggRank(clicks);
    const hitMilestone = EASTER_EGG_RANKS.find((r) => r.minClicks === clicks);

    if (hitMilestone) {
      onEasterEggTrigger({
        id: evId,
        kind: 'milestone',
        title: `Rank Unlocked · ${hitMilestone.title}`,
        body:
          clicks === 5
            ? 'You found the hidden 5-click Curious Coder secret. Keep clicking — there are more surprises and ranks to uncover!'
            : `You reached ${clicks} logo clicks and earned the "${hitMilestone.title}" badge in your sidebar.`,
        code: `rank = "${hitMilestone.title}"  # ${seenIdsRef.current.size}/${EASTER_EGG_VARIETIES.length} surprises found`,
        clicks,
        rank: rankAfter,
        discoveredCount: seenIdsRef.current.size,
        totalVarieties: EASTER_EGG_VARIETIES.length,
      });
      return;
    }

    onEasterEggTrigger({
      id: evId,
      kind: variety.kind,
      title: variety.title,
      body: variety.body,
      code: variety.code,
      clicks,
      rank: rankAfter,
      discoveredCount: seenIdsRef.current.size,
      totalVarieties: EASTER_EGG_VARIETIES.length,
    });
  };

  return (
    <aside
      aria-label="Course navigation"
      className={`${
        collapsed ? 'w-[68px]' : 'w-[256px]'
      } shrink-0 bg-[var(--sidebar-bg)] border-r border-[var(--line)] flex flex-col h-screen sticky top-0 select-none transition-[width,background-color,border-color] duration-200 ease-out`}
    >
      {/* Brand header with multi-variety logo easter egg & collapse button */}
      <div
        className={`h-[60px] border-b border-[var(--line)] flex items-center ${
          collapsed ? 'px-2 justify-center' : 'px-3 justify-between gap-1.5'
        }`}
      >
        <button
          type="button"
          onClick={handleLogoClick}
          title={
            progress.easterEggClicks > 0
              ? `Learn to Code · ${progress.easterEggClicks} clicks${currentRank ? ` · ${currentRank}` : ''}`
              : 'Learn to Code'
          }
          aria-label="Learn to Code logo"
          className={`relative flex items-center gap-2.5 py-1.5 px-1 rounded-lg hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left ${
            collapsed ? 'justify-center' : 'flex-1 min-w-0 justify-start'
          }`}
        >
          <span
            onAnimationEnd={() => setEggClass('')}
            className={`relative w-8 h-8 rounded-lg bg-[#0f172a] dark:bg-[var(--surface-2)] border border-slate-800 dark:border-[var(--line-strong)] text-white flex items-center justify-center shrink-0 font-code font-semibold text-xs tracking-tight ${eggClass}`}
          >
            {morphGlyph ? (
              <span className="text-[var(--pri)] text-[11px]">{morphGlyph}</span>
            ) : (
              <>
                <span className="text-[var(--pri)]">&lt;</span>/<span className="text-[var(--pri)]">&gt;</span>
              </>
            )}

            <AnimatePresence>
              {sparkToken && !reduceMotion && (
                <motion.span
                  key={sparkToken.id}
                  initial={{ opacity: 0.95, y: 0, x: 0, scale: 0.85 }}
                  animate={{ opacity: 0, y: -24, x: 10, scale: 1.05 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.72, ease: [0.16, 1, 0.3, 1] }}
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1 -right-2 font-code text-[10px] font-bold text-[var(--pri)] whitespace-nowrap"
                >
                  {sparkToken.text}
                </motion.span>
              )}
            </AnimatePresence>
          </span>

          {!collapsed && (
            <span className="block min-w-0">
              <span className="block font-display font-bold text-[15px] leading-tight text-[var(--ink)] tracking-tight truncate">
                Learn to <span className="text-[var(--pri)]">Code</span>
              </span>
              <span className="block text-[11px] font-medium text-[var(--muted)] truncate">
                {currentRank ? (
                  <span className="text-[var(--pri-text)]">{currentRank}</span>
                ) : (
                  `${COURSES.length} tracks · ${totalLessons} lessons`
                )}
              </span>
            </span>
          )}
        </button>

        {!collapsed && (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Minimize sidebar"
            aria-expanded={true}
            title="Minimize sidebar"
            className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Expand button when minimized */}
      {collapsed && (
        <div className="px-2 pt-2.5 pb-1 border-b border-[var(--line-subtle)]">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label="Expand sidebar"
            aria-expanded={false}
            title="Expand sidebar"
            className="w-full flex items-center justify-center py-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Scrollable Navigation Tabs with smooth gliding highlight */}
      <nav
        className={`flex-1 overflow-y-auto py-3 ${
          collapsed ? 'px-2 space-y-3' : 'px-3 space-y-5'
        }`}
      >
        <div className="space-y-0.5">
          {(() => {
            const reviewUnlock = getTabUnlockState('review', doneSet, guidedMode);
            const securityUnlock = getTabUnlockState('security', doneSet, guidedMode);
            const sandboxUnlock = getTabUnlockState('sandbox', doneSet, guidedMode);
            return (
              <>
                <NavRow
                  id="paths"
                  label="Paths & Home"
                  icon={Compass}
                  active={activeTab === 'paths'}
                  collapsed={collapsed}
                  onClick={() => onSelectTab('paths')}
                />
                <NavRow
                  id="review"
                  label="Review"
                  icon={RefreshCw}
                  meta={
                    totalDone > 0
                      ? `${totalDone} ready`
                      : bookmarkCount > 0
                        ? `${bookmarkCount} saved`
                        : undefined
                  }
                  locked={!reviewUnlock.unlocked}
                  lockHint={reviewUnlock.progressLabel || reviewUnlock.reason}
                  active={activeTab === 'review'}
                  collapsed={collapsed}
                  onClick={() => onSelectTab('review')}
                />
                <NavRow
                  id="security"
                  label="Security Audit"
                  icon={ShieldCheck}
                  meta={`${secCleared}/${SECURITY_CHALLENGES.length}`}
                  completedAll={secCleared === SECURITY_CHALLENGES.length && SECURITY_CHALLENGES.length > 0}
                  locked={!securityUnlock.unlocked}
                  lockHint={securityUnlock.progressLabel || securityUnlock.reason}
                  active={activeTab === 'security'}
                  collapsed={collapsed}
                  onClick={() => onSelectTab('security')}
                />
                <NavRow
                  id="sandbox"
                  label="Sandbox"
                  icon={BookOpen}
                  meta="Py · JS · HTML"
                  locked={!sandboxUnlock.unlocked}
                  lockHint={sandboxUnlock.progressLabel || sandboxUnlock.reason}
                  active={activeTab === 'sandbox'}
                  collapsed={collapsed}
                  onClick={() => onSelectTab('sandbox')}
                />
              </>
            );
          })()}
        </div>

        {COURSE_GROUPS.map((group) => {
          const groupCourses = COURSES.filter((c) => c.group === group.id);
          return (
            <div key={group.id}>
              {collapsed ? (
                <div className="h-px bg-[var(--line-subtle)] mx-2 mb-2.5" aria-hidden="true" />
              ) : (
                <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[var(--muted)]">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {groupCourses.map((course) => {
                  const list = LESSONS_BY_COURSE[course.id];
                  const completedCount = list.filter((l) => doneSet.has(l.id)).length;
                  const Icon = COURSE_ICONS[course.id];
                  const trackUnlock = getTabUnlockState(course.id, doneSet, guidedMode);
                  return (
                    <NavRow
                      key={course.id}
                      id={course.id}
                      label={course.shortName}
                      icon={Icon}
                      meta={`${completedCount}/${list.length}`}
                      completedAll={completedCount === list.length && list.length > 0}
                      locked={!trackUnlock.unlocked}
                      lockHint={trackUnlock.progressLabel || trackUnlock.reason}
                      active={activeTab === course.id}
                      collapsed={collapsed}
                      onClick={() => onSelectTab(course.id)}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Quick Resume from Break + Bottom Stats & Account / Settings */}
      <div
        className={`${
          collapsed ? 'p-2' : 'p-3'
        } border-t border-[var(--line)] space-y-2.5 bg-[var(--sidebar-bg)]`}
      >
        {lastActivity && (
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            onClick={onContinueLastActivity}
            title={`Continue: ${lastActivity.title} (${formatRelativeTime(lastActivity.updatedAt)})`}
            className={`w-full rounded-xl border border-[var(--pri)]/35 bg-[var(--pri-soft)]/70 hover:bg-[var(--pri-soft)] transition-colors cursor-pointer text-left ${
              collapsed ? 'p-2 flex items-center justify-center' : 'px-2.5 py-2 space-y-1'
            }`}
          >
            {collapsed ? (
              <Play className="w-3.5 h-3.5 text-[var(--pri)] fill-current" aria-hidden="true" />
            ) : (
              <>
                <div className="flex items-center justify-between gap-1.5 text-[10px] font-semibold text-[var(--pri-text)] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                    Continue
                  </span>
                  <span className="text-[var(--muted)] font-normal">
                    {formatRelativeTime(lastActivity.updatedAt)}
                  </span>
                </div>
                <div className="text-[11.5px] font-semibold text-[var(--ink)] truncate leading-snug">
                  {lastActivity.title}
                </div>
              </>
            )}
          </motion.button>
        )}

        {collapsed ? (
          <div
            title={`Streak: ${progress.streak} · Completed: ${totalDone}/${totalLessons}`}
            className="relative overflow-hidden rounded-lg bg-[var(--surface)] border border-[var(--line)] py-1.5 flex items-center justify-center gap-1 tabular-nums"
          >
            {unlockedStreakBadges.length > 0 && (
              <FloatingStreakParticles
                theme={habitSummary.thirtyDayUnlocked ? 'gold' : 'ember'}
                compact
                reduceMotion={reduceMotion}
              />
            )}
            <Flame className="relative z-10 w-3.5 h-3.5 text-[var(--pri)] shrink-0" aria-hidden="true" />
            <span className="relative z-10 text-[11px] font-semibold text-[var(--ink)] leading-none">
              {progress.streak}
            </span>
          </div>
        ) : (
          <div className="space-y-2 tabular-nums">
            <div className="grid grid-cols-2 gap-2">
              <div
                title="Resets if more than 24 hours pass without finishing a lesson"
                className={`relative overflow-hidden rounded-lg bg-[var(--surface)] border px-2.5 py-2 flex items-center gap-2 ${
                  unlockedStreakBadges.length > 0 ? 'border-[var(--pri)]/40' : 'border-[var(--line)]'
                }`}
              >
                {unlockedStreakBadges.length > 0 && (
                  <FloatingStreakParticles
                    theme={habitSummary.thirtyDayUnlocked ? 'gold' : 'ember'}
                    compact
                    reduceMotion={reduceMotion}
                  />
                )}
                <Flame className="relative z-10 w-3.5 h-3.5 text-[var(--pri)] shrink-0" aria-hidden="true" />
                <div className="relative z-10 min-w-0">
                  <div className="text-xs font-semibold text-[var(--ink)] leading-none">{progress.streak}</div>
                  <div className="text-[10px] text-[var(--muted)] mt-0.5">Streak</div>
                </div>
              </div>
              <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-2.5 py-2 flex items-center gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--green-dark)] leading-none">
                    {totalDone}/{totalLessons}
                  </div>
                  <div className="text-[10px] text-[var(--muted)] mt-0.5">Completed</div>
                </div>
              </div>
            </div>

            {/* Unlocked Milestone Streak Badges in Profile Widget with Spring Entrance & Floating Particles */}
            <AnimatePresence>
              {unlockedStreakBadges.length > 0 && (
                <motion.div
                  key="sidebar-streak-badges"
                  initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.92 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.92 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 20 }}
                  className="relative overflow-hidden rounded-lg bg-gradient-to-r from-[var(--surface)] to-[var(--pri-soft)]/50 border border-[var(--pri)]/35 px-2.5 py-1.5 flex items-center justify-between gap-2"
                >
                  <FloatingStreakParticles
                    theme={habitSummary.thirtyDayUnlocked ? 'gold' : 'ember'}
                    compact
                    reduceMotion={reduceMotion}
                  />
                  <div className="relative z-10 flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--ink)] min-w-0">
                    <Sparkles className="w-3 h-3 text-[var(--pri)] shrink-0" aria-hidden="true" />
                    <span className="truncate">Streak badges</span>
                  </div>
                  <div className="relative z-10 flex items-center gap-1 shrink-0">
                    {unlockedStreakBadges.map((b, bIdx) => (
                      <motion.button
                        key={b.id}
                        type="button"
                        initial={reduceMotion ? false : { scale: 0.35, opacity: 0, rotate: -18 }}
                        animate={{ scale: 1, opacity: 1, rotate: 0 }}
                        whileHover={reduceMotion ? undefined : { scale: 1.14, y: -1 }}
                        whileTap={{ scale: 0.9 }}
                        transition={{
                          type: 'spring',
                          stiffness: 440,
                          damping: 16,
                          delay: bIdx * 0.06,
                        }}
                        onClick={() => setProfileBadgeBurstKey((k) => k + 1)}
                        title={`${b.title} — tap to celebrate`}
                        className={`relative inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-code font-bold cursor-pointer ${
                          b.theme === 'gold'
                            ? 'bg-amber-500/15 border-amber-500/45 text-amber-700 dark:text-amber-300'
                            : 'bg-[var(--pri-soft)] border-[var(--pri)]/45 text-[var(--pri-text)]'
                        }`}
                      >
                        {bIdx === unlockedStreakBadges.length - 1 && (
                          <StreakUnlockBurst
                            burstKey={profileBadgeBurstKey}
                            theme={b.theme}
                            compact
                            reduceMotion={reduceMotion}
                          />
                        )}
                        {b.id === '30d' ? (
                          <Trophy className="w-2.5 h-2.5" />
                        ) : (
                          <Flame className="w-2.5 h-2.5" />
                        )}
                        <span>{b.label}</span>
                      </motion.button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        <div className={`flex items-center gap-1.5 ${collapsed ? 'flex-col' : 'flex-row'}`}>
          {user ? (
            <button
              type="button"
              onClick={onOpenSettings}
              title={`Synced as ${user.displayName || user.email || 'Google user'}`}
              className={`btn-flat py-1.5 text-xs min-w-0 ${
                collapsed ? 'w-full px-0 justify-center' : 'flex-1 px-2.5'
              }`}
            >
              {syncStatus === 'error' ? (
                <CloudOff className="w-3.5 h-3.5 text-[var(--danger)] shrink-0" />
              ) : (
                <Cloud className="w-3.5 h-3.5 text-[var(--green)] shrink-0" />
              )}
              {!collapsed && (
                <span className="truncate">
                  {syncStatus === 'syncing' ? 'Syncing...' : user.displayName?.split(' ')[0] || 'Synced'}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signIn()}
              title="Sign in with Google to sync progress across devices"
              className={`btn-flat py-1.5 text-xs whitespace-nowrap ${
                collapsed ? 'w-full px-0 justify-center' : 'flex-1 px-2.5'
              }`}
            >
              <Cloud className="w-3.5 h-3.5 text-[var(--sky)] shrink-0" />
              {!collapsed && <span>Cloud sync</span>}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
            className={`btn-flat p-1.5 text-[var(--dim)] hover:text-[var(--ink)] ${
              collapsed ? 'w-full justify-center' : 'w-auto'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  );
}

interface NavRowProps {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  meta?: string;
  completedAll?: boolean;
  locked?: boolean;
  lockHint?: string;
  active: boolean;
  collapsed: boolean;
  onClick: () => void;
}

function NavRow({
  id,
  label,
  icon: Icon,
  meta,
  completedAll,
  locked,
  lockHint,
  active,
  collapsed,
  onClick,
}: NavRowProps) {
  const titleText = locked
    ? `${label} · Locked${lockHint ? ` (${lockHint})` : ''}`
    : collapsed && meta
      ? `${label} (${meta})`
      : label;

  return (
    <button
      type="button"
      data-id={id}
      data-name={label}
      onClick={onClick}
      title={titleText}
      className={`relative w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors cursor-pointer ${
        collapsed ? 'justify-center' : 'justify-between'
      } ${
        active
          ? 'text-[var(--ink)] font-semibold'
          : locked
            ? 'text-[var(--muted)] opacity-75 hover:opacity-100 hover:bg-[var(--surface-hover)]/60'
            : 'text-[var(--dim)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)]/70'
      }`}
    >
      {active && (
        <motion.span
          layoutId="sidebarActiveHighlight"
          transition={{ type: 'spring', stiffness: 460, damping: 38 }}
          className="absolute inset-0 rounded-lg bg-[var(--surface)] border border-[var(--line)] shadow-xs"
          aria-hidden="true"
        />
      )}

      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
        <Icon
          className={`w-4 h-4 shrink-0 transition-colors ${
            active ? 'text-[var(--pri)]' : 'text-[var(--muted)]'
          }`}
        />
        {!collapsed && <span className="truncate">{label}</span>}
      </span>

      {!collapsed && locked ? (
        <span
          className="relative z-10 inline-flex items-center text-[var(--muted)] shrink-0"
          aria-label="Locked"
        >
          <Lock className="w-3 h-3" />
        </span>
      ) : !collapsed && meta ? (
        <span
          className={`relative z-10 text-[11px] font-code tabular-nums shrink-0 ${
            completedAll ? 'font-semibold text-[var(--green-dark)]' : 'text-[var(--muted)]'
          }`}
        >
          {meta}
        </span>
      ) : null}
    </button>
  );
}
