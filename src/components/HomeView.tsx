import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Bookmark,
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Compass,
  Cpu,
  FileText,
  Flame,
  FolderKanban,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Play,
  Rocket,
  RotateCcw,
  Server,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Trophy,
  Unlock,
  Wrench,
} from 'lucide-react';
import { COURSE_MAP, COURSES, PATHS, WELCOME_MESSAGES } from '../data/curriculumMeta';
import { ALL_LESSONS, LESSON_MAP, LESSONS_BY_COURSE } from '../data/lessons';
import {
  API_PLAYGROUND_EVENT,
  evaluateAllMilestones,
  type EvaluatedMilestone,
  type MilestoneIconKey,
} from '../data/milestones';
import { SECURITY_CHALLENGES } from '../data/securityQuizData';
import { useProgress } from '../context/ProgressContext';
import { HABIT_LOG_EVENT } from '../lib/habitTracker';
import { formatRelativeTime, type LastActivityRecord } from '../lib/lastActivity';
import {
  getApiPlaygroundUnlockState,
  getLessonUnlockState,
  getPathUnlockState,
  getRecommendedNextLesson,
  getTabUnlockState,
  getTrackUnlockState,
  getUnlockedTrackCount,
} from '../lib/progression';
import type { CourseId, Lesson, TabId } from '../types/course';
import { ApiPlayground } from './ApiPlayground';
import { DailyHabitStreakWidget } from './DailyHabitStreakWidget';
import type { ActiveTutorContext } from './LessonPlayer';
import { LockedGateCard } from './LockedGateCard';
import { SECURITY_AUDIT_EVENT, loadSecurityAuditStats } from './SecurityAuditModule';
import { SkillDiagnosticWidget } from './SkillDiagnosticWidget';
import { FloatingStreakParticles } from './StreakBadgeParticles';
import { TrackSchematic } from './TrackSchematic';
import { TranscriptCertificateModal } from './TranscriptCertificateModal';

const MILESTONE_ICONS: Record<MilestoneIconKey, React.ComponentType<{ className?: string }>> = {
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

interface HomeViewProps {
  activeTab: TabId;
  searchQuery: string;
  lastActivity: LastActivityRecord | null;
  onSelectTab: (tab: TabId) => void;
  onOpenLesson: (lessonId: string) => void;
  onContinueLastActivity: () => void;
  onClearSearch: () => void;
  onContextChange?: (ctx: ActiveTutorContext) => void;
  onCelebrateMilestone?: (milestone: EvaluatedMilestone) => void;
}

export function HomeView({
  activeTab,
  searchQuery,
  lastActivity,
  onSelectTab,
  onOpenLesson,
  onContinueLastActivity,
  onClearSearch,
  onContextChange,
  onCelebrateMilestone,
}: HomeViewProps) {
  const { progress, reduceMotion, guidedMode, setGuidedMode, toggleIntro, uncompleteLesson, toggleBookmark } = useProgress();
  const [welcomeIdx, setWelcomeIdx] = useState(() => Math.floor(Math.random() * WELCOME_MESSAGES.length));
  const [secCleared, setSecCleared] = useState<number>(() => loadSecurityAuditStats().clearedIds.length);
  const [externalMilestoneTick, setExternalMilestoneTick] = useState(0);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [transcriptPathId, setTranscriptPathId] = useState<string | null>(null);
  const lastTabRef = useRef(activeTab);

  const openTranscriptModal = (pathId: string | null = null) => {
    setTranscriptPathId(pathId);
    setTranscriptOpen(true);
  };

  useEffect(() => {
    const syncSec = () => {
      setSecCleared(loadSecurityAuditStats().clearedIds.length);
      setExternalMilestoneTick((n) => n + 1);
    };
    const syncExternal = () => setExternalMilestoneTick((n) => n + 1);
    window.addEventListener(SECURITY_AUDIT_EVENT, syncSec);
    window.addEventListener(API_PLAYGROUND_EVENT, syncExternal);
    window.addEventListener(HABIT_LOG_EVENT, syncExternal);
    window.addEventListener('storage', syncSec);
    return () => {
      window.removeEventListener(SECURITY_AUDIT_EVENT, syncSec);
      window.removeEventListener(API_PLAYGROUND_EVENT, syncExternal);
      window.removeEventListener(HABIT_LOG_EVENT, syncExternal);
      window.removeEventListener('storage', syncSec);
    };
  }, []);

  const evaluatedMilestones = useMemo(
    () => evaluateAllMilestones(progress),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [progress, externalMilestoneTick],
  );

  useEffect(() => {
    if (lastTabRef.current !== activeTab) {
      lastTabRef.current = activeTab;
      setWelcomeIdx((prev) => {
        const candidates = WELCOME_MESSAGES.map((_, i) => i).filter((i) => i !== prev);
        return candidates[Math.floor(Math.random() * candidates.length)];
      });
    }
  }, [activeTab]);

  const doneSet = useMemo(() => new Set(progress.done), [progress.done]);
  const bookmarkSet = useMemo(() => new Set(progress.bookmarks), [progress.bookmarks]);
  const welcome = WELCOME_MESSAGES[welcomeIdx];

  const resumeLesson: Lesson = useMemo(() => {
    if (
      progress.lastLessonId &&
      LESSON_MAP[progress.lastLessonId] &&
      getLessonUnlockState(progress.lastLessonId, doneSet, guidedMode).unlocked
    ) {
      const rec = progress.lessons[progress.lastLessonId];
      if (!doneSet.has(progress.lastLessonId) || (rec && rec.stepIndex > 0)) {
        return LESSON_MAP[progress.lastLessonId];
      }
    }
    return getRecommendedNextLesson(doneSet);
  }, [doneSet, guidedMode, progress.lastLessonId, progress.lessons]);

  const trimmedSearch = searchQuery.trim().toLowerCase();
  const searchMatches = useMemo(() => {
    if (!trimmedSearch) return [];
    return ALL_LESSONS.filter((l) => {
      const courseName = COURSE_MAP[l.course].name.toLowerCase();
      return (
        l.title.toLowerCase().includes(trimmedSearch) ||
        l.goal.toLowerCase().includes(trimmedSearch) ||
        l.kind.toLowerCase().includes(trimmedSearch) ||
        courseName.includes(trimmedSearch) ||
        l.id.toLowerCase() === trimmedSearch
      );
    });
  }, [trimmedSearch]);

  if (trimmedSearch) {
    return (
      <div className="max-w-5xl mx-auto px-5 lg:px-8 py-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">
              Search results for “{searchQuery.trim()}”
            </h1>
            <p className="text-sm text-[var(--dim)] mt-0.5 tabular-nums">
              {searchMatches.length} {searchMatches.length === 1 ? 'lesson' : 'lessons'} matched across 10 tracks
            </p>
          </div>
          <button type="button" onClick={onClearSearch} className="btn-flat text-xs">
            Clear search
          </button>
        </div>

        {searchMatches.length === 0 ? (
          <div className="surface-card rounded-xl p-8 text-center">
            <p className="text-sm font-semibold text-[var(--ink)]">No lessons matched that search.</p>
            <p className="text-xs text-[var(--dim)] mt-1">
              Try searching for Python, Git, CSS Grid, React, SQL, fetch, or Bug Hunt.
            </p>
          </div>
        ) : (
          <LessonCardGrid
            lessons={searchMatches}
            doneSet={doneSet}
            bookmarkSet={bookmarkSet}
            lessonRecords={progress.lessons}
            guidedMode={guidedMode}
            onOpenLesson={onOpenLesson}
            onUncomplete={uncompleteLesson}
            onToggleBookmark={toggleBookmark}
            showCourseName
          />
        )}
      </div>
    );
  }

  // Paths & Home dashboard
  if (activeTab === 'paths') {
    const totalDone = progress.done.length;
    const totalCount = ALL_LESSONS.length;
    const overallPct = totalCount ? Math.round((totalDone / totalCount) * 100) : 0;

    return (
      <div className="max-w-5xl mx-auto px-5 lg:px-8 py-7 space-y-9">
        {/* Rotating Greeting */}
        <motion.section
          key={welcomeIdx}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
          <h1 className="text-2xl lg:text-[28px] font-bold text-[var(--ink)] tracking-tight">
            {welcome.greeting}
          </h1>
          <p className="text-sm text-[var(--dim)] mt-1">{welcome.tip}</p>
        </motion.section>

        {/* Quick 3-Question Interactive Skill Diagnostic Widget */}
        <SkillDiagnosticWidget
          onSelectTab={onSelectTab}
          onOpenLesson={onOpenLesson}
        />

        {/* Executive Studio Spotlight Banner */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative overflow-hidden rounded-2xl border border-slate-800 dark:border-[var(--line-strong)] bg-gradient-to-br from-[#0f172a] via-[#152035] to-[#192842] dark:from-[#131b2c] dark:via-[#162135] dark:to-[#1a2740] text-white p-6 lg:p-7 shadow-[0_14px_38px_-18px_rgba(15,23,42,0.55)]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-12 w-72 h-44 rounded-full bg-sky-400/14 blur-3xl animate-ambient-drift"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 left-10 w-64 h-40 rounded-full bg-[#e54d2e]/14 blur-3xl animate-ambient-drift-rev"
          />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300 tabular-nums">
                {lastActivity ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      Pick up where you left off · {formatRelativeTime(lastActivity.updatedAt)}
                    </span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span>{lastActivity.contextLabel}</span>
                  </>
                ) : (
                  <>
                    <span>{COURSE_MAP[resumeLesson.course].name}</span>
                    <span aria-hidden="true" className="text-slate-500">·</span>
                    <span>{resumeLesson.kind}</span>
                  </>
                )}
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="inline-flex items-center gap-1 text-slate-200">
                  <Flame className="w-3.5 h-3.5 text-[#f26444] animate-flame" aria-hidden="true" />
                  {progress.streak} streak
                </span>
              </div>

              <h2 className="text-xl lg:text-2xl font-bold text-white leading-tight tracking-tight truncate">
                {lastActivity ? lastActivity.title : resumeLesson.title}
              </h2>
              <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
                {lastActivity ? lastActivity.subtitle : resumeLesson.goal}
              </p>

              {/* Sleek Emerald Mastery Bar */}
              <div className="pt-2 max-w-md">
                <div className="flex items-center justify-between text-xs font-medium text-slate-300 mb-1.5 tabular-nums">
                  <span>
                    Overall mastery ({totalDone} of {totalCount} lessons)
                  </span>
                  <span className="font-code text-emerald-400 font-semibold">{overallPct}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(overallPct, totalDone > 0 ? 3 : 0)}%` }}
                    transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                    className="h-full rounded-full progress-fill-live"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0">
              <motion.div whileHover={{ scale: 1.06 }} transition={{ type: 'spring', stiffness: 400, damping: 24 }}>
                <ProgressRing pct={overallPct} size={68} darkBg />
              </motion.div>
              <div className="flex flex-col gap-2">
                <motion.button
                  type="button"
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                  onClick={lastActivity ? onContinueLastActivity : () => onOpenLesson(resumeLesson.id)}
                  className="btn-primary group text-sm px-5 py-2.5 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current transition-transform group-hover:scale-110" />
                  {lastActivity
                    ? 'Continue where you left off'
                    : progress.lessons[resumeLesson.id]?.stepIndex
                      ? 'Continue lesson'
                      : 'Start next lesson'}
                </motion.button>
                {lastActivity && (lastActivity.kind !== 'lesson' || lastActivity.lessonId !== resumeLesson.id) && (
                  <button
                    type="button"
                    onClick={() => onOpenLesson(resumeLesson.id)}
                    className="text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer text-center truncate max-w-[230px]"
                  >
                    Or next lesson: {resumeLesson.title}
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.section>

        {/* Daily Coding Habit Streak Tracker with 7-Day & 30-Day Celebratory Rewards */}
        <DailyHabitStreakWidget
          sevenDayMilestone={evaluatedMilestones.badges.find((b) => b.id === 'badge-streak-7')}
          thirtyDayMilestone={evaluatedMilestones.badges.find((b) => b.id === 'badge-streak-30')}
          onCelebrateMilestone={onCelebrateMilestone}
        />

        {/* Guided Learning Paths with Interactive Visual Route Maps */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">Learning paths</h2>
                <span className="text-[11px] font-code text-[var(--muted)] tabular-nums">
                  · {guidedMode ? `Guided sequence (${getUnlockedTrackCount(doneSet, guidedMode)}/${COURSES.length} tracks unlocked)` : 'Free explore (all unlocked)'}
                </span>
              </div>
              <p className="text-xs text-[var(--dim)] mt-0.5">
                {guidedMode
                  ? 'Paths, tracks, and lessons unlock step-by-step so you always have one clear next task instead of 121 lessons at once.'
                  : 'Free explore is active — jump directly into any path, track, lesson, or security lab.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setGuidedMode(!guidedMode)}
                className="btn-flat text-xs px-3 py-2 whitespace-nowrap"
                title={
                  guidedMode
                    ? 'Unlock all lessons and tracks immediately'
                    : 'Re-enable step-by-step beginner progression locks'
                }
              >
                {guidedMode ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-[var(--muted)]" />
                    Free explore
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-[var(--pri)]" />
                    Guided lock
                  </>
                )}
              </button>
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => openTranscriptModal(null)}
                className="btn-flat text-xs px-3.5 py-2 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--pri)]" />
                Export transcript &amp; certificate
              </motion.button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PATHS.map((path, idx) => {
              const pathMilestone = evaluatedMilestones.paths.find((m) => m.id === `path-complete-${path.id}`);
              return (
                <PathJourneyCard
                  key={path.id}
                  path={path}
                  idx={idx}
                  doneSet={doneSet}
                  guidedMode={guidedMode}
                  onOpenLesson={onOpenLesson}
                  onExportCertificate={() => openTranscriptModal(path.id)}
                  onCelebrate={
                    pathMilestone && pathMilestone.unlocked && onCelebrateMilestone
                      ? () => onCelebrateMilestone(pathMilestone)
                      : undefined
                  }
                />
              );
            })}
          </div>
        </section>

        {/* Completion Transcript & Milestone Certificate Modal */}
        <TranscriptCertificateModal
          open={transcriptOpen}
          initialPathId={transcriptPathId}
          onClose={() => setTranscriptOpen(false)}
        />

        {/* Milestone Badges Showcase with Spring Physics & Celebration Replay */}
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">Milestone badges</h2>
              <p className="text-xs text-[var(--dim)] mt-0.5">
                Earn badges as you ship lessons, clear Backend API Playground missions, harden security, and finish full paths.
              </p>
            </div>
            <span className="text-xs font-code text-[var(--muted)] tabular-nums">
              {evaluatedMilestones.badges.filter((b) => b.unlocked).length} of {evaluatedMilestones.badges.length} unlocked
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {evaluatedMilestones.badges.map((badge, bIdx) => {
              const Icon = MILESTONE_ICONS[badge.icon];
              const pct = badge.target > 0 ? Math.min(100, Math.round((badge.current / badge.target) * 100)) : 0;
              const isStreakBadge = badge.id.startsWith('badge-streak-');
              const streakTheme = badge.id === 'badge-streak-30' ? 'gold' : 'ember';
              return (
                <motion.button
                  key={`${badge.id}-${badge.unlocked ? 'unlocked' : 'locked'}`}
                  type="button"
                  initial={
                    reduceMotion
                      ? false
                      : badge.unlocked && isStreakBadge
                        ? { opacity: 0, y: 14, scale: 0.88, rotate: -1.5 }
                        : { opacity: 0, y: 8 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                  transition={
                    badge.unlocked && isStreakBadge
                      ? { delay: bIdx * 0.03, type: 'spring', stiffness: 360, damping: 16 }
                      : { delay: bIdx * 0.03, type: 'spring', stiffness: 360, damping: 28 }
                  }
                  whileHover={{ y: -2.5, scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    if (badge.unlocked && onCelebrateMilestone) {
                      onCelebrateMilestone(badge);
                    } else if (badge.id === 'badge-api-inspector') {
                      onSelectTab('backend');
                    } else if (badge.id === 'badge-security-guardian' || badge.id === 'badge-zero-trust') {
                      onSelectTab('security');
                    } else if (badge.id === 'badge-bug-hunter') {
                      onSelectTab('bughunt');
                    } else {
                      onOpenLesson(resumeLesson.id);
                    }
                  }}
                  className={`relative overflow-hidden surface-card surface-card-interactive rounded-xl p-3.5 text-left flex flex-col justify-between gap-3 cursor-pointer ${
                    badge.unlocked
                      ? isStreakBadge && badge.id === 'badge-streak-30'
                        ? 'border-amber-500/45 bg-gradient-to-br from-[var(--surface)] to-amber-500/14'
                        : isStreakBadge
                          ? 'border-[var(--pri)]/45 bg-gradient-to-br from-[var(--surface)] to-[var(--pri-soft)]/50'
                          : 'border-[var(--green)]/45 bg-gradient-to-br from-[var(--surface)] to-[var(--green-soft)]/45'
                      : ''
                  }`}
                >
                  {badge.unlocked && isStreakBadge && (
                    <FloatingStreakParticles theme={streakTheme} compact reduceMotion={reduceMotion} />
                  )}

                  <div className="relative z-10 flex items-start justify-between gap-2">
                    <motion.div
                      initial={
                        reduceMotion
                          ? false
                          : badge.unlocked && isStreakBadge
                            ? { scale: 0.5, rotate: -16 }
                            : false
                      }
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 16, delay: 0.08 }}
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                        badge.unlocked
                          ? isStreakBadge && badge.id === 'badge-streak-30'
                            ? 'bg-amber-500/15 border-amber-500/45 text-amber-600 dark:text-amber-300'
                            : isStreakBadge
                              ? 'bg-[var(--pri-soft)] border-[var(--pri)]/40 text-[var(--pri-text)]'
                              : 'bg-[var(--green-soft)] border-[var(--green)]/40 text-[var(--green-dark)]'
                          : 'bg-[var(--surface-2)] border-[var(--line)] text-[var(--muted)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </motion.div>
                    <span
                      className={`text-[11px] font-code font-semibold tabular-nums ${
                        badge.unlocked ? 'text-[var(--green-dark)]' : 'text-[var(--muted)]'
                      }`}
                    >
                      {badge.unlocked ? 'Earned' : `${pct}%`}
                    </span>
                  </div>

                  <div className="relative z-10 space-y-1">
                    <h3 className="text-[13px] font-bold text-[var(--ink)] leading-snug">{badge.title}</h3>
                    <p className="text-[11px] text-[var(--dim)] leading-snug">{badge.requirement}</p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-1 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                        className="h-full rounded-full progress-fill-live"
                      />
                    </div>
                    <div className="text-[10.5px] font-medium text-[var(--muted)] flex items-center justify-between">
                      <span>{badge.unlocked ? 'Click to celebrate' : 'Click to work toward badge'}</span>
                      <ArrowRight className="w-3 h-3" />
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Interactive Security Hardening & Threat Mitigation Callout */}
        {(() => {
          const secUnlock = getTabUnlockState('security', doneSet, guidedMode);
          return (
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 28 }}
              className={`surface-card rounded-2xl p-5 lg:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                secUnlock.unlocked
                  ? 'border-[var(--green)]/35 bg-gradient-to-r from-[var(--surface)] via-[var(--surface)] to-[var(--green-soft)]/55'
                  : 'border-[var(--line)] bg-[var(--surface)] opacity-90'
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                    secUnlock.unlocked
                      ? 'bg-[var(--green-soft)] border-[var(--green)]/30 text-[var(--green-dark)]'
                      : 'bg-[var(--surface-2)] border-[var(--line)] text-[var(--muted)]'
                  }`}
                >
                  {secUnlock.unlocked ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                    <span className={secUnlock.unlocked ? 'text-[var(--green-dark)]' : 'text-[var(--muted)]'}>
                      {secUnlock.unlocked ? 'Interactive Security Lab' : 'Unlocks after coding foundations'}
                    </span>
                    <span aria-hidden="true" className="text-[var(--muted)]">·</span>
                    <span className="font-code text-[var(--muted)]">
                      {secUnlock.unlocked
                        ? `${secCleared}/${SECURITY_CHALLENGES.length} threats mitigated`
                        : secUnlock.progressLabel}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">
                    Security Hardening &amp; Threat Mitigation
                  </h2>
                  <p className="text-xs text-[var(--dim)] leading-relaxed max-w-xl">
                    {secUnlock.unlocked
                      ? 'Test your instincts on XSS, CSRF, SQL injection, Zero Trust gateways, Redis token buckets, and webhook HMAC signatures before launch.'
                      : secUnlock.reason}
                  </p>
                </div>
              </div>

              <motion.button
                type="button"
                whileHover={{ y: -1.5, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                onClick={() => {
                  if (secUnlock.unlocked) {
                    onSelectTab('security');
                  } else if (secUnlock.actionLessonId) {
                    onOpenLesson(secUnlock.actionLessonId);
                  } else {
                    onSelectTab('security');
                  }
                }}
                className={`${
                  secUnlock.unlocked ? 'btn-primary' : 'btn-flat'
                } text-xs sm:text-[13px] px-4 py-2.5 shrink-0`}
              >
                {secUnlock.unlocked ? (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    {secCleared > 0 ? 'Continue Security Audit' : 'Launch Security Audit'}
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-[var(--muted)]" />
                    {secUnlock.actionLabel || 'Continue foundation'}
                  </>
                )}
                <ArrowRight className="w-3.5 h-3.5" />
              </motion.button>
            </motion.section>
          );
        })()}

        {/* All 10 Tracks Grid with Domain Visual Schematics */}
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--ink)] tracking-tight">All 10 tracks</h2>
              <p className="text-xs text-[var(--dim)] mt-0.5">
                {guidedMode
                  ? 'Tracks unlock naturally as you finish foundational skills so you build confidence step-by-step.'
                  : 'Visual modules spanning fundamentals, web UI, full-stack data, mobile apps, and AI engineering.'}
              </p>
            </div>
            <span className="text-xs font-code text-[var(--muted)] tabular-nums">
              {getUnlockedTrackCount(doneSet, guidedMode)} of {COURSES.length} unlocked
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {COURSES.map((c, idx) => {
              const list = LESSONS_BY_COURSE[c.id];
              const doneCount = list.filter((l) => doneSet.has(l.id)).length;
              const pct = list.length ? Math.round((doneCount / list.length) * 100) : 0;
              const Icon = COURSE_ICONS[c.id];
              const trackUnlock = getTrackUnlockState(c.id, doneSet, guidedMode);
              const isLocked = !trackUnlock.unlocked;
              return (
                <motion.button
                  key={c.id}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.025 * idx, duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={{ y: isLocked ? -1 : -2 }}
                  whileTap={{ scale: 0.985 }}
                  onClick={() => onSelectTab(c.id)}
                  title={isLocked ? trackUnlock.reason : `${c.name} (${doneCount}/${list.length})`}
                  className={`surface-card surface-card-interactive rounded-xl p-3 text-left cursor-pointer flex flex-col justify-between gap-3 group ${
                    isLocked ? 'opacity-70 hover:opacity-100' : ''
                  }`}
                >
                  <div className={isLocked ? 'grayscale opacity-75' : ''}>
                    <TrackSchematic courseId={c.id} variant="compact" />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <Icon className="w-3.5 h-3.5 text-[var(--muted)] group-hover:text-[var(--pri)] group-hover:scale-110 transition-all shrink-0" />
                        <span className="font-semibold text-[13px] text-[var(--ink)] truncate">{c.shortName}</span>
                      </span>
                      {isLocked ? (
                        <Lock className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-label="Locked" />
                      ) : (
                        <span className="text-[11px] font-code font-semibold text-[var(--green-dark)] tabular-nums shrink-0">
                          {pct}%
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="text-[11px] text-[var(--muted)] tabular-nums truncate">
                        {isLocked ? trackUnlock.progressLabel || 'Complete prerequisite' : `${doneCount}/${list.length} lessons`}
                      </div>
                      <div className="h-1 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${isLocked ? 0 : pct}%` }}
                          transition={{ delay: 0.1 + idx * 0.03, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                          className="h-full rounded-full progress-fill-live"
                        />
                      </div>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // Course Track View
  const courseId = activeTab as CourseId;
  const course = COURSE_MAP[courseId];
  const lessons = LESSONS_BY_COURSE[courseId] || [];
  const doneInCourse = lessons.filter((l) => doneSet.has(l.id)).length;
  const coursePct = lessons.length ? Math.round((doneInCourse / lessons.length) * 100) : 0;
  const nextCourseLesson = lessons.find((l) => !doneSet.has(l.id)) || lessons[0];
  const isAboutOpen = Boolean(progress.introOpen[courseId]);
  const CourseIcon = COURSE_ICONS[courseId];
  const trackUnlock = getTrackUnlockState(courseId, doneSet, guidedMode);
  const apiPlaygroundUnlock =
    courseId === 'backend' ? getApiPlaygroundUnlockState(doneSet, guidedMode) : { unlocked: true };

  const chunks: Lesson[][] = [];
  for (let i = 0; i < lessons.length; i += 6) {
    chunks.push(lessons.slice(i, i + 6));
  }

  return (
    <div className="max-w-5xl mx-auto px-5 lg:px-8 py-7 space-y-6">
      {/* Architectural Module Header with Domain Schematic */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="surface-card relative overflow-hidden rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
      >
        <div className="flex-1 space-y-2.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--muted)] tabular-nums">
            <CourseIcon className="w-3.5 h-3.5 text-[var(--pri)]" />
            <span>{course.name} track</span>
            <span aria-hidden="true">·</span>
            <span>{lessons.length} interactive lessons</span>
            {!trackUnlock.unlocked && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--ink)]">
                  <Lock className="w-3 h-3" />
                  Locked in sequence
                </span>
              </>
            )}
          </div>

          <h1 className="text-2xl lg:text-[28px] font-bold text-[var(--ink)] tracking-tight leading-tight">
            {course.name}
          </h1>
          <p className="text-sm text-[var(--dim)] max-w-xl leading-relaxed">{course.aboutSummary}</p>

          <div className="pt-1.5 max-w-md space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--dim)] tabular-nums">
              <span>
                {doneInCourse} of {lessons.length} completed
              </span>
              <span className="font-code font-semibold text-[var(--green-dark)]">{coursePct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${coursePct}%` }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="h-full rounded-full progress-fill-live"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 shrink-0">
          <div className={`hidden sm:block ${!trackUnlock.unlocked ? 'grayscale opacity-75' : ''}`}>
            <TrackSchematic courseId={courseId} variant="hero" />
          </div>
          {trackUnlock.unlocked && nextCourseLesson ? (
            <button
              type="button"
              onClick={() => onOpenLesson(nextCourseLesson.id)}
              className="btn-primary text-sm px-5 py-2.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {doneInCourse === 0
                ? 'Start track'
                : doneInCourse === lessons.length
                  ? 'Review track'
                  : 'Continue track'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                trackUnlock.actionLessonId
                  ? onOpenLesson(trackUnlock.actionLessonId)
                  : onSelectTab(trackUnlock.actionTab || 'python')
              }
              className="btn-primary text-sm px-5 py-2.5"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              {trackUnlock.actionLabel || 'Start prerequisite'}
            </button>
          )}
        </div>
      </motion.section>

      {/* Calm Prerequisite Gate when Track is Locked in Guided Sequence */}
      {!trackUnlock.unlocked && (
        <LockedGateCard
          title={`Unlock ${course.name} by finishing the prerequisite first`}
          subtitle={`${lessons.length} lessons queued up and ready as soon as you're set`}
          unlock={trackUnlock}
          onPrimaryAction={() =>
            trackUnlock.actionLessonId
              ? onOpenLesson(trackUnlock.actionLessonId)
              : onSelectTab(trackUnlock.actionTab || 'python')
          }
          onUnlockFreeExplore={() => setGuidedMode(false)}
        />
      )}

      {/* Collapsible About Card (Starts Collapsed By Default) */}
      <section className="surface-card rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => toggleIntro(courseId)}
          aria-expanded={isAboutOpen}
          className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-hover)]/60 transition-colors cursor-pointer"
        >
          <span className="text-sm font-semibold text-[var(--ink)]">What you’ll learn & honest scope</span>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--dim)]">
            {isAboutOpen ? 'Hide' : 'Read overview'}
            <motion.span
              animate={{ rotate: isAboutOpen ? 180 : 0 }}
              transition={{ duration: 0.18 }}
              className="inline-flex"
            >
              <ChevronDown className="w-4 h-4" />
            </motion.span>
          </span>
        </button>

        <AnimatePresence initial={false}>
          {isAboutOpen && (
            <motion.div
              key="about-body"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="px-5 pb-5 pt-3 border-t border-[var(--line-subtle)] space-y-3 text-sm text-[var(--dim)] leading-relaxed">
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 list-none pl-0 m-0">
                  {course.aboutLearn.map((item, itemIdx) => (
                    <motion.li
                      key={item}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: itemIdx * 0.04, duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="flex items-start gap-2 rounded-lg bg-[var(--surface-2)] border border-[var(--line-subtle)] px-3 py-2 text-xs text-[var(--ink)]"
                    >
                      <Check className="w-3.5 h-3.5 text-[var(--green)] shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </motion.li>
                  ))}
                </ul>
                <p className="text-xs text-[var(--dim)] pt-2.5 border-t border-[var(--line-subtle)]">
                  <strong className="font-semibold text-[var(--ink)]">Honest scope:</strong> {course.honestNote}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Interactive API Mocking & REST Endpoint Testing Playground directly inside Backend & APIs */}
      {trackUnlock.unlocked && courseId === 'backend' && (
        apiPlaygroundUnlock.unlocked ? (
          <ApiPlayground onContextChange={onContextChange} />
        ) : (
          <LockedGateCard
            compact
            title="REST & Mock API Playground unlocks after HTTP basics"
            subtitle="Inspect live JSON payloads, HTTP methods, and response status codes"
            unlock={apiPlaygroundUnlock}
            onPrimaryAction={() =>
              apiPlaygroundUnlock.actionLessonId
                ? onOpenLesson(apiPlaygroundUnlock.actionLessonId)
                : onSelectTab('backend')
            }
            onUnlockFreeExplore={() => setGuidedMode(false)}
          />
        )
      )}

      {/* Lesson Cards grouped in rows of 6 with spring-physics Module Completion celebration */}
      {trackUnlock.unlocked && (
        <div className="space-y-8">
          {chunks.map((chunk, chunkIdx) => {
            const startNum = chunkIdx * 6 + 1;
            const endNum = startNum + chunk.length - 1;
            const doneInModule = chunk.filter((l) => doneSet.has(l.id)).length;
            const modulePct = chunk.length ? Math.round((doneInModule / chunk.length) * 100) : 0;
            const isModuleComplete = chunk.length > 0 && doneInModule === chunk.length;
            const isModuleUnlocked = chunk.some(
              (l) => getLessonUnlockState(l.id, doneSet, guidedMode).unlocked
            );
            const moduleMilestone = evaluatedMilestones.modules.find(
              (m) => m.id === `module-complete-${courseId}-${chunkIdx + 1}`
            );

            return (
              <section key={startNum} className="space-y-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-xs font-semibold text-[var(--muted)] tabular-nums inline-flex items-center gap-2">
                    {isModuleComplete ? (
                      <motion.span
                        initial={{ scale: 0.5, rotate: -14 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 20 }}
                        className="inline-flex text-[var(--green)]"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </motion.span>
                    ) : !isModuleUnlocked ? (
                      <Lock className="w-3.5 h-3.5 text-[var(--muted)]" aria-hidden="true" />
                    ) : null}
                    <span className={isModuleComplete ? 'text-[var(--green-dark)]' : ''}>
                      Module {chunkIdx + 1} · Lessons {startNum}–{endNum}
                      {!isModuleUnlocked ? ` · Unlocks after Module ${chunkIdx}` : ''}
                    </span>
                  </h2>

                  <div className="w-20 h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden shrink-0">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${modulePct}%` }}
                      transition={{ type: 'spring', stiffness: 280, damping: 28 }}
                      className="h-full rounded-full progress-fill-live"
                    />
                  </div>

                  <span className="text-[11px] font-code font-semibold tabular-nums text-[var(--muted)]">
                    {doneInModule}/{chunk.length}
                  </span>

                  <div className="flex-1 h-px bg-[var(--line)] min-w-[24px]" aria-hidden="true" />

                  {isModuleComplete && moduleMilestone && onCelebrateMilestone && (
                    <motion.button
                      type="button"
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      whileHover={{ y: -1.5, scale: 1.03 }}
                      whileTap={{ scale: 0.94 }}
                      transition={{ type: 'spring', stiffness: 440, damping: 22 }}
                      onClick={() => onCelebrateMilestone(moduleMilestone)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--green)]/40 bg-[var(--green-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--green-dark)] cursor-pointer hover:brightness-95 transition-all"
                    >
                      <Sparkles className="w-3 h-3" />
                      Module complete · Celebrate
                    </motion.button>
                  )}
                </div>
                <LessonCardGrid
                  lessons={chunk}
                  startNumber={startNum}
                  doneSet={doneSet}
                  bookmarkSet={bookmarkSet}
                  lessonRecords={progress.lessons}
                  guidedMode={guidedMode}
                  onOpenLesson={onOpenLesson}
                  onUncomplete={uncompleteLesson}
                  onToggleBookmark={toggleBookmark}
                />
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* Interactive Learning Path Card with Visual Milestone Route Map */
function PathJourneyCard({
  path,
  idx,
  doneSet,
  guidedMode,
  onOpenLesson,
  onExportCertificate,
  onCelebrate,
}: {
  path: (typeof PATHS)[number];
  idx: number;
  doneSet: Set<string>;
  guidedMode: boolean;
  onOpenLesson: (lessonId: string) => void;
  onExportCertificate?: () => void;
  onCelebrate?: () => void;
}) {
  const validIds = path.lessonIds.filter((id) => Boolean(LESSON_MAP[id]));
  const doneInPath = validIds.filter((id) => doneSet.has(id)).length;
  const pct = validIds.length ? Math.round((doneInPath / validIds.length) * 100) : 0;
  const nextId = validIds.find((id) => !doneSet.has(id)) || validIds[0];
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const pathUnlock = getPathUnlockState(path, doneSet, guidedMode);
  const isPathLocked = !pathUnlock.unlocked;
  const previewLesson = LESSON_MAP[hoveredId || nextId];

  const isFeatured = Boolean(path.featured);
  const maxNodes = isFeatured ? 12 : 8;

  // Sample evenly spaced milestone nodes so the route stays crisp and scannable
  const milestones = useMemo(() => {
    if (validIds.length <= maxNodes) return validIds;
    const picked: string[] = [];
    for (let i = 0; i < maxNodes; i++) {
      const targetIdx = Math.round((i / (maxNodes - 1)) * (validIds.length - 1));
      picked.push(validIds[targetIdx]);
    }
    return picked;
  }, [maxNodes, validIds]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: idx * 0.04, duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: isPathLocked ? -1 : -2 }}
      className={`surface-card surface-card-interactive rounded-xl p-5 flex flex-col justify-between gap-4 ${
        isPathLocked
          ? 'opacity-80 hover:opacity-100'
          : isFeatured
            ? 'md:col-span-2 border-[var(--pri)]/45 bg-gradient-to-br from-[var(--surface)] via-[var(--surface)] to-[var(--pri-soft)]/45'
            : ''
      }`}
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)] tabular-nums">
          <div className="flex items-center gap-2">
            {isFeatured && !isPathLocked && (
              <span className="font-semibold text-[var(--pri-text)] bg-[var(--pri-soft)] border border-[var(--pri)]/30 px-2 py-0.5 rounded-md text-[11px]">
                Recommended straight path
              </span>
            )}
            {isPathLocked && (
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--muted)]">
                <Lock className="w-3 h-3" />
                Locked
              </span>
            )}
            <span className="font-code">{validIds.length} lessons</span>
          </div>
          {isPathLocked ? (
            <span className="font-code text-[11px] font-semibold text-[var(--pri-text)]">
              {pathUnlock.progressLabel}
            </span>
          ) : (
            <span className="font-code font-semibold text-[var(--green-dark)]">{pct}% complete</span>
          )}
        </div>
        <h3 className={`font-bold text-[var(--ink)] tracking-tight ${isFeatured ? 'text-lg' : 'text-base'}`}>
          {path.title}
        </h3>
        <p className="text-[13px] text-[var(--dim)] leading-relaxed">
          {isPathLocked && pathUnlock.reason ? pathUnlock.reason : path.summary}
        </p>
        {!isPathLocked && path.stages && path.stages.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
            {path.stages.map((st) => (
              <div
                key={st}
                className="text-[11px] font-medium text-[var(--ink)] bg-[var(--surface-2)] border border-[var(--line-subtle)] rounded-lg px-2.5 py-1.5 truncate"
              >
                {st}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Visual Connected Milestone Route */}
      <div className="rounded-lg bg-[var(--surface-2)] border border-[var(--line-subtle)] px-3.5 py-3 space-y-2.5">
        <div className="relative flex items-center justify-between">
          <div
            className="absolute left-2 right-2 top-1/2 -translate-y-1/2 h-0.5 bg-[var(--line)]"
            aria-hidden="true"
          />
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: pct > 0 && !isPathLocked ? `calc(${pct}% - 16px)` : '0px' }}
            transition={{ delay: 0.14 + idx * 0.05, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-2 top-1/2 -translate-y-1/2 h-0.5 bg-[var(--green)]"
            aria-hidden="true"
          />
          {milestones.map((lid, mIdx) => {
            const lesson = LESSON_MAP[lid];
            const isDone = doneSet.has(lid);
            const isNext = !isPathLocked && lid === nextId;
            const nodeUnlocked = !isPathLocked && getLessonUnlockState(lid, doneSet, guidedMode).unlocked;
            return (
              <motion.button
                key={`${lid}-${mIdx}`}
                type="button"
                whileHover={{ scale: nodeUnlocked ? 1.24 : 1.08 }}
                whileTap={{ scale: 0.92 }}
                onMouseEnter={() => setHoveredId(lid)}
                onMouseLeave={() => setHoveredId(null)}
                onFocus={() => setHoveredId(lid)}
                onBlur={() => setHoveredId(null)}
                onClick={() => {
                  if (isPathLocked) {
                    if (pathUnlock.actionLessonId) onOpenLesson(pathUnlock.actionLessonId);
                    return;
                  }
                  onOpenLesson(nodeUnlocked ? lid : nextId);
                }}
                title={
                  nodeUnlocked
                    ? lesson?.title
                    : `${lesson?.title} · Complete earlier steps to unlock`
                }
                aria-label={
                  nodeUnlocked
                    ? `Open ${lesson?.title}`
                    : `${lesson?.title} (locked — opens current next step)`
                }
                className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                  isDone
                    ? 'bg-[var(--green)] text-white'
                    : isNext
                      ? 'bg-[var(--pri)] text-white animate-milestone-pulse'
                      : nodeUnlocked
                        ? 'bg-[var(--surface)] border-2 border-[var(--line-strong)] hover:border-[var(--sky)]'
                        : 'bg-[var(--surface-subtle)] border border-[var(--line)] text-[var(--muted)]'
                }`}
              >
                {isDone ? (
                  <Check className="w-3 h-3 stroke-[3]" />
                ) : !nodeUnlocked ? (
                  <Lock className="w-2.5 h-2.5" />
                ) : null}
              </motion.button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={previewLesson?.id || 'none'}
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -3 }}
            transition={{ duration: 0.14 }}
            className="flex items-center justify-between gap-2 text-[11px]"
          >
            <span className="text-[var(--dim)] truncate">
              {isPathLocked
                ? 'Starts with: '
                : hoveredId
                  ? 'Milestone: '
                  : 'Up next: '}
              <strong className="font-semibold text-[var(--ink)]">{previewLesson?.title}</strong>
            </span>
            <span className="font-code text-[var(--muted)] shrink-0">
              {previewLesson ? COURSE_MAP[previewLesson.course].shortName : ''}
            </span>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        {!isPathLocked && doneInPath === validIds.length && validIds.length > 0 && onExportCertificate && (
          <motion.button
            type="button"
            whileHover={{ y: -1, scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            onClick={onExportCertificate}
            className="btn-flat text-xs py-1.5 px-3 border-sky-500/40 text-sky-700 dark:text-sky-300 bg-sky-500/10 whitespace-nowrap"
          >
            <Award className="w-3.5 h-3.5" />
            Certificate &amp; transcript
          </motion.button>
        )}
        {!isPathLocked && onCelebrate && (
          <motion.button
            type="button"
            whileHover={{ y: -1, scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            onClick={onCelebrate}
            className="btn-flat text-xs py-1.5 px-3 border-[var(--green)]/40 text-[var(--green-dark)] bg-[var(--green-soft)] whitespace-nowrap"
          >
            <Trophy className="w-3.5 h-3.5" />
            Celebrate path
          </motion.button>
        )}
        <button
          type="button"
          onClick={() => {
            if (isPathLocked) {
              if (pathUnlock.actionLessonId) onOpenLesson(pathUnlock.actionLessonId);
              return;
            }
            if (nextId) onOpenLesson(nextId);
          }}
          className="btn-flat group text-xs py-1.5 px-3"
        >
          {isPathLocked ? (
            <>
              <Lock className="w-3 h-3 text-[var(--muted)]" />
              {pathUnlock.actionLabel || 'Start prerequisite'}
            </>
          ) : doneInPath === validIds.length && validIds.length > 0 ? (
            'Review path'
          ) : doneInPath > 0 ? (
            'Continue path'
          ) : (
            'Start path'
          )}
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>
    </motion.div>
  );
}

function ProgressRing({
  pct,
  size = 64,
  darkBg = false,
}: {
  pct: number;
  size?: number;
  darkBg?: boolean;
}) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(100, Math.max(0, pct)) / 100) * circ;

  return (
    <div
      className="relative hidden sm:flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={darkBg ? 'rgba(255,255,255,0.14)' : 'var(--line)'}
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={darkBg ? '#34d399' : 'var(--green)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <span
        className={`absolute text-xs font-code font-semibold tabular-nums ${
          darkBg ? 'text-white' : 'text-[var(--ink)]'
        }`}
      >
        {pct}%
      </span>
    </div>
  );
}

interface LessonCardGridProps {
  lessons: Lesson[];
  startNumber?: number;
  doneSet: Set<string>;
  bookmarkSet: Set<string>;
  lessonRecords: Record<string, { stepIndex: number; completed: boolean }>;
  guidedMode: boolean;
  onOpenLesson: (lessonId: string) => void;
  onUncomplete: (lessonId: string) => void;
  onToggleBookmark: (lessonId: string) => void;
  showCourseName?: boolean;
}

const STEP_TYPE_LABEL: Record<string, string> = {
  teach: 'Explain concept',
  quiz: 'Multiple choice',
  spot: 'Tap-the-line inspect',
  assemble: 'Tap-to-build code',
  fill: 'Tap-to-fill blank',
  practice: 'Write live code',
  web: 'Live HTML/CSS',
  try: 'Terminal try',
};

function summarizeLessonCadence(lesson: Lesson): string {
  const hasDrills = lesson.steps.some((s) => s.t === 'assemble' || s.t === 'spot');
  if (lesson.steps.some((s) => s.t === 'practice')) {
    return hasDrills ? 'Explain · Drills · Live Code' : 'Explain · Quiz · Live Code';
  }
  if (lesson.steps.some((s) => s.t === 'web')) {
    return hasDrills ? 'Explain · Drills · Live HTML' : 'Explain · Quiz · Live HTML';
  }
  return hasDrills ? 'Explain · Drills · Terminal' : 'Explain · Quiz · Terminal';
}

function LessonCardGrid({
  lessons,
  startNumber = 1,
  doneSet,
  bookmarkSet,
  lessonRecords,
  guidedMode,
  onOpenLesson,
  onUncomplete,
  onToggleBookmark,
  showCourseName,
}: LessonCardGridProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {lessons.map((lesson, i) => {
        const course = COURSE_MAP[lesson.course];
        const isDone = doneSet.has(lesson.id);
        const isBookmarked = bookmarkSet.has(lesson.id);
        const rec = lessonRecords[lesson.id];
        const stepCount = lesson.steps.length;
        const inProgress = !isDone && rec && rec.stepIndex > 0;
        const cardNum = String(startNumber + i).padStart(2, '0');
        const unlock = getLessonUnlockState(lesson.id, doneSet, guidedMode);
        const isLocked = !unlock.unlocked;

        const handleCardOpen = () => {
          if (isLocked && unlock.actionLessonId) {
            onOpenLesson(unlock.actionLessonId);
            return;
          }
          onOpenLesson(lesson.id);
        };

        return (
          <motion.div
            key={lesson.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              delay: Math.min(i * 0.035, 0.21),
              duration: 0.24,
              ease: [0.16, 1, 0.3, 1],
            }}
            whileHover={{ y: isLocked ? -1 : -3 }}
            whileTap={{ scale: 0.99 }}
            className={`surface-card surface-card-interactive group rounded-xl overflow-hidden flex flex-col justify-between ${
              isLocked
                ? 'opacity-65 hover:opacity-95'
                : isDone
                  ? 'border-[var(--green)]/45'
                  : inProgress
                    ? 'border-[var(--pri)]/45'
                    : ''
            }`}
          >
            <button
              type="button"
              onClick={handleCardOpen}
              title={isLocked ? unlock.reason : lesson.title}
              className="p-4 pb-3.5 text-left space-y-2.5 cursor-pointer flex-1 flex flex-col"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-medium text-[var(--muted)] tabular-nums truncate">
                  {showCourseName ? `${course.shortName} · ` : ''}
                  {lesson.kind} · {stepCount} steps
                </div>

                <span
                  className={`w-6 h-6 rounded-md flex items-center justify-center text-[11px] font-code font-semibold shrink-0 tabular-nums transition-all group-hover:scale-105 ${
                    isLocked
                      ? 'bg-[var(--surface-subtle)] text-[var(--muted)] border border-[var(--line)]'
                      : isDone
                        ? 'bg-[var(--green-soft)] text-[var(--green-dark)] border border-[var(--green)]/30'
                        : inProgress
                          ? 'bg-[var(--pri-soft)] text-[var(--pri-text)] border border-[var(--pri)]/30'
                          : 'bg-[var(--surface-subtle)] text-[var(--dim)] border border-[var(--line)]'
                  }`}
                >
                  {isLocked ? (
                    <Lock className="w-3 h-3" />
                  ) : isDone ? (
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  ) : (
                    cardNum
                  )}
                </span>
              </div>

              <h3 className="text-[15px] font-semibold text-[var(--ink)] leading-snug group-hover:text-[var(--pri-text)] transition-colors">
                {lesson.title}
              </h3>

              <p className="text-xs text-[var(--dim)] leading-relaxed line-clamp-2 flex-1">
                {isLocked && unlock.reason ? unlock.reason : lesson.goal}
              </p>

              {/* Visual Step Cadence Bar (shows each step in the lesson!) */}
              <div className="pt-1.5 space-y-1">
                <div className="flex items-center gap-1" aria-hidden="true">
                  {lesson.steps.map((st, sIdx) => {
                    const stepDone = isDone || (inProgress && sIdx < rec.stepIndex);
                    const stepActive = !isLocked && inProgress && sIdx === rec.stepIndex;
                    return (
                      <span
                        key={sIdx}
                        title={STEP_TYPE_LABEL[st.t] || st.t}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          stepDone
                            ? 'bg-[var(--green)]'
                            : stepActive
                              ? 'bg-[var(--pri)]'
                              : 'bg-[var(--surface-subtle)]'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-[var(--muted)] tabular-nums">
                  <span>{summarizeLessonCadence(lesson)}</span>
                  {isLocked ? (
                    <span className="font-medium text-[var(--muted)]">Locked</span>
                  ) : isDone ? (
                    <span className="font-medium text-[var(--green-dark)]">Done</span>
                  ) : inProgress ? (
                    <span className="font-medium text-[var(--pri-text)]">
                      Step {Math.min(rec.stepIndex + 1, stepCount)}/{stepCount}
                    </span>
                  ) : null}
                </div>
              </div>
            </button>

            <div className="px-4 py-2.5 bg-[var(--surface-2)] border-t border-[var(--line-subtle)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleCardOpen}
                className={`text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors truncate ${
                  isLocked
                    ? 'text-[var(--muted)] group-hover:text-[var(--ink)]'
                    : 'text-[var(--ink)] group-hover:text-[var(--pri-text)]'
                }`}
              >
                {isLocked ? (
                  <>
                    <Lock className="w-3 h-3 shrink-0" />
                    <span className="truncate">Finish previous step</span>
                  </>
                ) : (
                  <>
                    <span>{isDone ? 'Review answers' : inProgress ? 'Resume' : 'Start lesson'}</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>

              <div className="flex items-center gap-2.5 shrink-0">
                {isDone && (
                  <button
                    type="button"
                    onClick={() => onUncomplete(lesson.id)}
                    title="Mark lesson not done"
                    className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                )}

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.85 }}
                  onClick={() => onToggleBookmark(lesson.id)}
                  aria-pressed={isBookmarked}
                  aria-label={isBookmarked ? `Remove bookmark for ${lesson.title}` : `Bookmark ${lesson.title}`}
                  title={isBookmarked ? 'Saved in Review → Saved & Bookmarked' : 'Save lesson to Bookmarks'}
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-md cursor-pointer transition-colors ${
                    isBookmarked
                      ? 'text-[var(--pri-text)] bg-[var(--pri-soft)] border border-[var(--pri)]/30'
                      : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] border border-transparent'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current text-[var(--pri)]' : ''}`} />
                  <span>{isBookmarked ? 'Saved' : 'Save'}</span>
                </motion.button>
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
