import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  FolderKanban,
  Layers,
  Lightbulb,
  ListChecks,
  Play,
  RefreshCw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { COURSE_MAP, COURSES, PATHS } from '../data/curriculumMeta';
import { LESSON_MAP, LESSONS_BY_COURSE } from '../data/lessons';
import { useProgress } from '../context/ProgressContext';
import type { CourseId, FillStep, Lesson, QuizStep, TeachStep } from '../types/course';
import { InteractiveVisual } from './InteractiveVisual';

type ScopeTab = 'quick' | 'saved' | 'paths' | 'tracks' | 'modules' | 'lessons';
type ReviewModeStage = 'hub' | 'recap' | 'drill' | 'finished';

interface ReviewDrillItem {
  id: string;
  lessonId: string;
  lessonTitle: string;
  courseId: CourseId;
  courseName: string;
  moduleLabel: string;
  step: QuizStep | FillStep;
  refresher?: TeachStep;
  shuffledOrder?: number[];
}

interface CompletedModuleInfo {
  id: string;
  courseId: CourseId;
  courseName: string;
  courseShortName: string;
  moduleNumber: number;
  startNum: number;
  endNum: number;
  completedLessons: Lesson[];
  totalInModule: number;
  drillCount: number;
}

interface CompletedTrackInfo {
  courseId: CourseId;
  courseName: string;
  courseShortName: string;
  completedLessons: Lesson[];
  totalLessons: number;
  drillCount: number;
}

interface CompletedPathInfo {
  pathId: string;
  title: string;
  summary: string;
  completedLessons: Lesson[];
  totalInPath: number;
  drillCount: number;
}

interface ActiveReviewSelection {
  label: string;
  subtitle: string;
  lessonIds: string[];
}

const LARGE_LESSON_THRESHOLD = 4;
const LARGE_DRILL_THRESHOLD = 10;
const BREAK_THRESHOLD_MS = 24 * 60 * 60 * 1000;

function normalize(s: string): string {
  return s.trim().replace(/\s+/g, ' ');
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function countDrillsInLesson(lesson: Lesson): number {
  return lesson.steps.filter((s) => s.t === 'quiz' || s.t === 'fill').length;
}

function getModuleLabelForLesson(lesson: Lesson): string {
  const trackLessons = LESSONS_BY_COURSE[lesson.course] || [];
  const idx = trackLessons.findIndex((l) => l.id === lesson.id);
  if (idx < 0) return 'Module 1';
  const modNum = Math.floor(idx / 6) + 1;
  return `Module ${modNum}`;
}

function formatTimeAway(lastAt: number): string {
  if (!lastAt) return '';
  const diffMs = Date.now() - lastAt;
  const days = Math.floor(diffMs / (24 * 60 * 60 * 1000));
  if (days >= 7) {
    const weeks = Math.floor(days / 7);
    return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} since your last lesson`;
  }
  if (days >= 1) {
    return `${days} ${days === 1 ? 'day' : 'days'} since your last lesson`;
  }
  return '';
}

interface ReviewModeProps {
  onGoToPaths: () => void;
  onOpenLesson?: (lessonId: string) => void;
}

export function ReviewMode({ onGoToPaths, onOpenLesson }: ReviewModeProps) {
  const { progress, reduceMotion, toggleBookmark } = useProgress();

  // Hub & scope picker state
  const [stage, setStage] = useState<ReviewModeStage>('hub');
  const [scopeTab, setScopeTab] = useState<ScopeTab>('quick');
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);
  const [drillLimit, setDrillLimit] = useState<number>(8);
  const [activeSelection, setActiveSelection] = useState<ActiveReviewSelection | null>(null);

  // Recap card state
  const [recapIdx, setRecapIdx] = useState(0);

  // Drill session state
  const [roundSeed, setRoundSeed] = useState(1);
  const [deck, setDeck] = useState<ReviewDrillItem[]>([]);
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [selectedQuiz, setSelectedQuiz] = useState<number | null>(null);
  const [fillVal, setFillVal] = useState('');
  const [fillOk, setFillOk] = useState<boolean | null>(null);
  const [showRefresher, setShowRefresher] = useState(false);
  const [missedLessonIds, setMissedLessonIds] = useState<string[]>([]);

  const doneSet = useMemo(() => new Set(progress.done), [progress.done]);
  const bookmarkSet = useMemo(() => new Set(progress.bookmarks), [progress.bookmarks]);

  // All valid bookmarked lessons (most recently saved first)
  const bookmarkedLessons = useMemo<Lesson[]>(() => {
    return [...progress.bookmarks]
      .reverse()
      .map((id) => LESSON_MAP[id])
      .filter((l): l is Lesson => Boolean(l));
  }, [progress.bookmarks]);

  const bookmarkedDrillsCount = useMemo(
    () => bookmarkedLessons.reduce((sum, l) => sum + countDrillsInLesson(l), 0),
    [bookmarkedLessons]
  );

  // All valid completed lessons in completion order (most recent last)
  const completedLessons = useMemo<Lesson[]>(() => {
    return progress.done
      .map((id) => LESSON_MAP[id])
      .filter((l): l is Lesson => Boolean(l));
  }, [progress.done]);

  const recentLessons = useMemo<Lesson[]>(() => {
    return [...completedLessons].reverse().slice(0, 4);
  }, [completedLessons]);

  const completedTracks = useMemo<CompletedTrackInfo[]>(() => {
    const out: CompletedTrackInfo[] = [];
    for (const c of COURSES) {
      const trackLessons = LESSONS_BY_COURSE[c.id] || [];
      const doneInTrack = trackLessons.filter((l) => doneSet.has(l.id));
      if (doneInTrack.length > 0) {
        out.push({
          courseId: c.id,
          courseName: c.name,
          courseShortName: c.shortName,
          completedLessons: doneInTrack,
          totalLessons: trackLessons.length,
          drillCount: doneInTrack.reduce((acc, l) => acc + countDrillsInLesson(l), 0),
        });
      }
    }
    return out;
  }, [doneSet]);

  const completedModules = useMemo<CompletedModuleInfo[]>(() => {
    const out: CompletedModuleInfo[] = [];
    for (const c of COURSES) {
      const trackLessons = LESSONS_BY_COURSE[c.id] || [];
      for (let i = 0; i < trackLessons.length; i += 6) {
        const chunk = trackLessons.slice(i, i + 6);
        const doneInChunk = chunk.filter((l) => doneSet.has(l.id));
        if (doneInChunk.length > 0) {
          const modNum = Math.floor(i / 6) + 1;
          out.push({
            id: `${c.id}-m${modNum}`,
            courseId: c.id,
            courseName: c.name,
            courseShortName: c.shortName,
            moduleNumber: modNum,
            startNum: i + 1,
            endNum: i + chunk.length,
            completedLessons: doneInChunk,
            totalInModule: chunk.length,
            drillCount: doneInChunk.reduce((acc, l) => acc + countDrillsInLesson(l), 0),
          });
        }
      }
    }
    return out;
  }, [doneSet]);

  const completedPaths = useMemo<CompletedPathInfo[]>(() => {
    const out: CompletedPathInfo[] = [];
    for (const p of PATHS) {
      const valid = p.lessonIds
        .map((id) => LESSON_MAP[id])
        .filter((l): l is Lesson => Boolean(l));
      const doneInPath = valid.filter((l) => doneSet.has(l.id));
      if (doneInPath.length > 0) {
        out.push({
          pathId: p.id,
          title: p.title,
          summary: p.summary,
          completedLessons: doneInPath,
          totalInPath: valid.length,
          drillCount: doneInPath.reduce((acc, l) => acc + countDrillsInLesson(l), 0),
        });
      }
    }
    return out;
  }, [doneSet]);

  const totalAvailableDrills = useMemo(
    () => completedLessons.reduce((sum, l) => sum + countDrillsInLesson(l), 0),
    [completedLessons]
  );

  const isLargeHistory =
    completedLessons.length > LARGE_LESSON_THRESHOLD ||
    totalAvailableDrills > LARGE_DRILL_THRESHOLD ||
    completedTracks.length > 1;

  const isReturningFromBreak =
    progress.lastAt > 0 && Date.now() - progress.lastAt > BREAK_THRESHOLD_MS;

  const timeAwayLabel = formatTimeAway(progress.lastAt);

  // Build balanced drill deck for a given selection of lesson IDs
  const buildDeckForLessons = (lessonIds: string[], limitCount: number): ReviewDrillItem[] => {
    const validIds = Array.from(new Set(lessonIds)).filter((id) => Boolean(LESSON_MAP[id]));
    const byLessonBuckets: ReviewDrillItem[][] = [];

    for (const lid of validIds) {
      const lesson = LESSON_MAP[lid];
      if (!lesson) continue;
      const meta = COURSE_MAP[lesson.course];
      const moduleLabel = getModuleLabelForLesson(lesson);
      const firstTeach = lesson.steps.find((s): s is TeachStep => s.t === 'teach');
      const lessonItems: ReviewDrillItem[] = [];

      lesson.steps.forEach((s, stepIndex) => {
        // Find nearest preceding teach step as a targeted refresher hint
        let refresher: TeachStep | undefined = firstTeach;
        for (let back = stepIndex - 1; back >= 0; back--) {
          const candidate = lesson.steps[back];
          if (candidate.t === 'teach') {
            refresher = candidate;
            break;
          }
        }

        if (s.t === 'quiz') {
          lessonItems.push({
            id: `${lid}-s${stepIndex}`,
            lessonId: lid,
            lessonTitle: lesson.title,
            courseId: lesson.course,
            courseName: meta.name,
            moduleLabel,
            step: s,
            refresher,
            shuffledOrder: shuffle(s.options.map((_, i) => i)),
          });
        } else if (s.t === 'fill') {
          lessonItems.push({
            id: `${lid}-s${stepIndex}`,
            lessonId: lid,
            lessonTitle: lesson.title,
            courseId: lesson.course,
            courseName: meta.name,
            moduleLabel,
            step: s,
            refresher,
          });
        }
      });

      if (lessonItems.length > 0) {
        byLessonBuckets.push(shuffle(lessonItems));
      }
    }

    // Round-robin pick across shuffled lesson buckets so multi-lesson reviews stay balanced
    const shuffledBuckets = shuffle(byLessonBuckets);
    const balanced: ReviewDrillItem[] = [];
    let added = true;
    while (added && (limitCount === 0 || balanced.length < limitCount)) {
      added = false;
      for (const bucket of shuffledBuckets) {
        const nextItem = bucket.pop();
        if (nextItem) {
          balanced.push(nextItem);
          added = true;
          if (limitCount > 0 && balanced.length >= limitCount) break;
        }
      }
    }

    return shuffle(balanced);
  };

  // Build Concept Recap cards for activeSelection
  const recapCards = useMemo(() => {
    if (!activeSelection) return [];
    const cards: {
      lessonId: string;
      lessonTitle: string;
      courseName: string;
      moduleLabel: string;
      goal: string;
      teach: TeachStep;
    }[] = [];

    for (const lid of activeSelection.lessonIds) {
      const lesson = LESSON_MAP[lid];
      if (!lesson) continue;
      const meta = COURSE_MAP[lesson.course];
      const moduleLabel = getModuleLabelForLesson(lesson);
      const teaches = lesson.steps.filter((s): s is TeachStep => s.t === 'teach');
      // Take the primary concept step from each lesson so catch-up stays crisp and scannable
      const keyTeach = teaches[0];
      if (keyTeach) {
        cards.push({
          lessonId: lid,
          lessonTitle: lesson.title,
          courseName: meta.name,
          moduleLabel,
          goal: lesson.goal,
          teach: keyTeach,
        });
      }
    }
    return cards;
  }, [activeSelection]);

  const launchDrillSession = (selection: ActiveReviewSelection, customLimit?: number) => {
    const effectiveLimit = customLimit ?? drillLimit;
    const built = buildDeckForLessons(selection.lessonIds, effectiveLimit);
    setActiveSelection(selection);
    setDeck(built);
    setRoundSeed((s) => s + 1);
    setIdx(0);
    setScore(0);
    setAnswered(false);
    setSelectedQuiz(null);
    setFillVal('');
    setFillOk(null);
    setShowRefresher(false);
    setMissedLessonIds([]);
    setStage(built.length > 0 ? 'drill' : 'recap');
  };

  const launchRecapSession = (selection: ActiveReviewSelection) => {
    setActiveSelection(selection);
    setRecapIdx(0);
    setStage('recap');
  };

  const toggleCustomLesson = (lessonId: string) => {
    setSelectedLessonIds((prev) =>
      prev.includes(lessonId) ? prev.filter((id) => id !== lessonId) : [...prev, lessonId]
    );
  };

  // EMPTY STATE: No completed lessons AND no bookmarked lessons yet
  if (completedLessons.length === 0 && bookmarkedLessons.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-5 lg:px-8 py-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="surface-card rounded-2xl p-8 text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-xl bg-[var(--surface-subtle)] border border-[var(--line)] text-[var(--pri)] mx-auto flex items-center justify-center">
            <RefreshCw className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-[var(--ink)] tracking-tight">
            Smart Review unlocks after your first lesson or bookmark
          </h1>
          <p className="text-sm text-[var(--dim)] max-w-md mx-auto leading-relaxed">
            As you complete lessons or bookmark tricky topics, Review automatically catalogs them here so you can refresh concepts, revisit saved lessons, and run targeted catch-up drills anytime.
          </p>
          <button type="button" onClick={onGoToPaths} className="btn-primary text-sm">
            Browse lessons
          </button>
        </motion.div>
      </div>
    );
  }

  // STAGE 1: SMART REVIEW HUB & SCOPE PICKER
  if (stage === 'hub') {
    const hasCompleted = completedLessons.length > 0;
    const effectiveScopeTab: ScopeTab =
      !hasCompleted && bookmarkedLessons.length > 0 ? 'saved' : scopeTab;

    const scopeTabs: { id: ScopeTab; label: string; count: number; icon: React.ComponentType<{ className?: string }> }[] = hasCompleted
      ? [
          { id: 'quick', label: 'Quick Catch-Up', count: completedLessons.length, icon: Sparkles },
          { id: 'saved', label: 'Saved & Bookmarked', count: bookmarkedLessons.length, icon: Bookmark },
          { id: 'paths', label: 'Paths', count: completedPaths.length, icon: Compass },
          { id: 'tracks', label: 'Tracks', count: completedTracks.length, icon: FolderKanban },
          { id: 'modules', label: 'Modules', count: completedModules.length, icon: Layers },
          { id: 'lessons', label: 'Lessons', count: completedLessons.length, icon: ListChecks },
        ]
      : [{ id: 'saved', label: 'Saved & Bookmarked', count: bookmarkedLessons.length, icon: Bookmark }];

    const customSelectedCount = selectedLessonIds.filter((id) => doneSet.has(id)).length;
    const customDrillCount = selectedLessonIds
      .filter((id) => doneSet.has(id))
      .reduce((acc, id) => acc + (LESSON_MAP[id] ? countDrillsInLesson(LESSON_MAP[id]) : 0), 0);

    return (
      <div className="max-w-5xl mx-auto px-5 lg:px-8 py-7 space-y-6">
        {/* Header & Completed Footprint Summary */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-wrap items-end justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--pri-text)]">
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Smart Review & Catch-Up</span>
            </div>
            <h1 className="text-2xl lg:text-[28px] font-bold text-[var(--ink)] tracking-tight">
              {isLargeHistory ? 'What would you like to review?' : 'Review what you’ve learned'}
            </h1>
            <p className="text-sm text-[var(--dim)] max-w-2xl">
              {isLargeHistory
                ? 'You have completed quite a bit of material — pick a specific path, track, module, or set of lessons below so your review stays focused and easy to catch up on.'
                : 'Review pulls concepts and practice drills directly from the lessons you have already finished — without ever altering your completed marks.'}
            </p>
          </div>

          {/* Drill Length Selector */}
          <div className="flex items-center gap-1.5 bg-[var(--surface-subtle)] border border-[var(--line)] rounded-xl p-1">
            {[
              { val: 6, label: 'Quick · 6' },
              { val: 8, label: 'Standard · 8' },
              { val: 14, label: 'Deep · 14' },
              { val: 0, label: 'All' },
            ].map((opt) => {
              const active = drillLimit === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setDrillLimit(opt.val)}
                  className={`relative px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                    active ? 'text-[var(--ink)]' : 'text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="reviewLengthPill"
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="absolute inset-0 rounded-lg bg-[var(--surface)] border border-[var(--line)] shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* Smart Returning-Learner / Large-History Guidance Banner */}
        {(isLargeHistory || isReturningFromBreak) && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.04, duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            className="relative overflow-hidden rounded-2xl border border-slate-800 dark:border-[var(--line-strong)] bg-gradient-to-br from-[#0f172a] via-[#152035] to-[#192842] text-white p-5 lg:p-6 shadow-[0_14px_34px_-18px_rgba(15,23,42,0.5)]"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 right-10 w-64 h-40 rounded-full bg-sky-400/12 blur-3xl animate-ambient-drift"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-20 left-8 w-56 h-36 rounded-full bg-[#e54d2e]/12 blur-3xl animate-ambient-drift-rev"
            />

            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="space-y-2 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-300 tabular-nums">
                  {isReturningFromBreak ? (
                    <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                      <Clock className="w-3.5 h-3.5" />
                      Welcome back · {timeAwayLabel}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                      <Sparkles className="w-3.5 h-3.5" />
                      {completedLessons.length} lessons · {completedModules.length}{' '}
                      {completedModules.length === 1 ? 'module' : 'modules'} · {completedTracks.length}{' '}
                      {completedTracks.length === 1 ? 'track' : 'tracks'} completed
                    </span>
                  )}
                </div>

                <h2 className="text-lg lg:text-xl font-bold text-white tracking-tight">
                  {isReturningFromBreak
                    ? 'Take 60 seconds to catch right back up'
                    : 'Your review library is growing — choose where to focus'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {isReturningFromBreak
                    ? 'Skim a Quick Concept Recap of your most recent completed lessons, or jump straight into focused drills from any past path, track, or module.'
                    : `With ${totalAvailableDrills} practice drills across your history, picking a recent catch-up set, a specific module, or a learning path gives you a sharper refresher than randomizing everything at once.`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <motion.button
                  type="button"
                  whileHover={{ y: -1.5 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() =>
                    launchRecapSession({
                      label: 'Recent Catch-Up Recap',
                      subtitle: `Your last ${recentLessons.length} completed ${recentLessons.length === 1 ? 'lesson' : 'lessons'}`,
                      lessonIds: recentLessons.map((l) => l.id),
                    })
                  }
                  className="btn-primary text-xs sm:text-sm px-4 py-2.5"
                >
                  <BookOpen className="w-4 h-4" />
                  60s Concept Catch-Up
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() =>
                    launchDrillSession({
                      label: 'Recent Catch-Up Drills',
                      subtitle: `Last ${recentLessons.length} completed lessons`,
                      lessonIds: recentLessons.map((l) => l.id),
                    })
                  }
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Drill recent lessons
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}

        {/* Footprint Stat Strip (What Review Knows You Completed + Saved) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 tabular-nums">
          {[
            { label: 'Completed lessons', value: completedLessons.length, sub: `${totalAvailableDrills} review drills`, tab: 'lessons' as ScopeTab },
            { label: 'Saved & Bookmarked', value: bookmarkedLessons.length, sub: `${bookmarkedDrillsCount} saved drills`, tab: 'saved' as ScopeTab },
            { label: 'Modules touched', value: completedModules.length, sub: 'Grouped in sets of 6', tab: 'modules' as ScopeTab },
            { label: 'Tracks studied', value: completedTracks.length, sub: `of ${COURSES.length} total tracks`, tab: 'tracks' as ScopeTab },
            { label: 'Active paths', value: completedPaths.length, sub: `of ${PATHS.length} guided routes`, tab: 'paths' as ScopeTab },
          ].map((stat, sIdx) => {
            const isStatClickable = hasCompleted || stat.tab === 'saved';
            return (
              <motion.button
                key={stat.label}
                type="button"
                disabled={!isStatClickable}
                onClick={() => isStatClickable && setScopeTab(stat.tab)}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 * sIdx, duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                whileHover={isStatClickable ? { y: -2 } : undefined}
                className={`surface-card rounded-xl p-3.5 space-y-0.5 text-left transition-colors ${
                  isStatClickable ? 'cursor-pointer hover:border-[var(--line-strong)]' : 'opacity-70 cursor-default'
                } ${effectiveScopeTab === stat.tab && stat.tab === 'saved' ? 'border-[var(--pri)]/45' : ''}`}
              >
                <div className="text-[11px] font-medium text-[var(--muted)] flex items-center justify-between gap-1">
                  <span className="truncate">{stat.label}</span>
                  {stat.tab === 'saved' && (
                    <Bookmark className={`w-3 h-3 shrink-0 ${bookmarkedLessons.length > 0 ? 'fill-current text-[var(--pri)]' : 'text-[var(--muted)]'}`} />
                  )}
                </div>
                <div className="text-xl font-bold font-code text-[var(--ink)]">{stat.value}</div>
                <div className="text-[11px] text-[var(--dim)] truncate">{stat.sub}</div>
              </motion.button>
            );
          })}
        </div>

        {/* Scope Category Switcher (All within Review!) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {scopeTabs.map((tab) => {
            const active = effectiveScopeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScopeTab(tab.id)}
                className={`relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--dim)] hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="reviewScopeTabPill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-xl bg-[var(--surface)] border border-[var(--line-strong)] shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-2">
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      active
                        ? 'text-[var(--pri)]'
                        : tab.id === 'saved' && bookmarkedLessons.length > 0
                          ? 'text-[var(--pri)]'
                          : 'text-[var(--muted)]'
                    }`}
                  />
                  <span>{tab.label}</span>
                  <span className="text-[10.5px] font-code px-1.5 py-0.5 rounded-md bg-[var(--surface-subtle)] text-[var(--muted)] tabular-nums">
                    {tab.count}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Scope Content Panel */}
        <AnimatePresence mode="wait">
          <motion.div
            key={effectiveScopeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            {/* QUICK CATCH-UP PRESETS */}
            {effectiveScopeTab === 'quick' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Preset 1: Recent Catch-Up */}
                <motion.div
                  whileHover={{ y: -2 }}
                  className="surface-card surface-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4 border-[var(--pri)]/35"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                      <span className="font-semibold text-[var(--pri-text)] inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        Best for returning after a break
                      </span>
                      <span className="font-code tabular-nums">
                        {recentLessons.length} {recentLessons.length === 1 ? 'lesson' : 'lessons'}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[var(--ink)]">Recent Lessons Catch-Up</h3>
                    <p className="text-xs text-[var(--dim)] leading-relaxed">
                      Focuses strictly on the last {recentLessons.length}{' '}
                      {recentLessons.length === 1 ? 'lesson' : 'lessons'} you completed so you remember right where you left off.
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {recentLessons.map((l) => (
                        <span
                          key={l.id}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--surface-2)] border border-[var(--line)] text-[var(--ink)] font-medium truncate max-w-[200px]"
                        >
                          {l.title}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        launchDrillSession({
                          label: 'Recent Catch-Up',
                          subtitle: `Last ${recentLessons.length} completed lessons`,
                          lessonIds: recentLessons.map((l) => l.id),
                        })
                      }
                      className="btn-primary text-xs py-2 px-3.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Start drills
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        launchRecapSession({
                          label: 'Recent Catch-Up',
                          subtitle: `Last ${recentLessons.length} completed lessons`,
                          lessonIds: recentLessons.map((l) => l.id),
                        })
                      }
                      className="btn-flat text-xs py-2 px-3"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[var(--sky)]" />
                      Concept recap first
                    </button>
                  </div>
                </motion.div>

                {/* Preset 2: Balanced Mix Across Everything Completed */}
                <motion.div
                  whileHover={{ y: -2 }}
                  className="surface-card surface-card-interactive rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                      <span className="font-semibold text-[var(--green-dark)] inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        Balanced spaced repetition
                      </span>
                      <span className="font-code tabular-nums">{totalAvailableDrills} drills available</span>
                    </div>
                    <h3 className="text-base font-bold text-[var(--ink)]">All Completed History Mix</h3>
                    <p className="text-xs text-[var(--dim)] leading-relaxed">
                      Samples evenly across all {completedLessons.length} completed{' '}
                      {completedLessons.length === 1 ? 'lesson' : 'lessons'} spanning {completedTracks.length}{' '}
                      {completedTracks.length === 1 ? 'track' : 'tracks'} for long-term retention.
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {completedTracks.slice(0, 5).map((t) => (
                        <span
                          key={t.courseId}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--green-soft)] border border-[var(--green)]/30 text-[var(--green-dark)] font-medium tabular-nums"
                        >
                          {t.courseShortName} ({t.completedLessons.length})
                        </span>
                      ))}
                      {completedTracks.length > 5 && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-[var(--surface-2)] border border-[var(--line)] text-[var(--muted)]">
                          +{completedTracks.length - 5} more
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        launchDrillSession({
                          label: 'All Completed Mix',
                          subtitle: `Balanced across ${completedLessons.length} lessons`,
                          lessonIds: completedLessons.map((l) => l.id),
                        })
                      }
                      className="btn-primary text-xs py-2 px-3.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Start mixed round
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        launchRecapSession({
                          label: 'Full Concept Recap',
                          subtitle: `${completedLessons.length} completed lessons`,
                          lessonIds: completedLessons.map((l) => l.id),
                        })
                      }
                      className="btn-flat text-xs py-2 px-3"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[var(--sky)]" />
                      Browse recaps
                    </button>
                  </div>
                </motion.div>
              </div>
            )}

            {/* SAVED & BOOKMARKED LESSONS */}
            {effectiveScopeTab === 'saved' && (
              <div className="space-y-4">
                {bookmarkedLessons.length === 0 ? (
                  <div className="surface-card rounded-2xl p-8 text-center space-y-3">
                    <div className="w-11 h-11 rounded-xl bg-[var(--pri-soft)] border border-[var(--pri)]/30 text-[var(--pri)] mx-auto flex items-center justify-center">
                      <Bookmark className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-[var(--ink)]">No bookmarked lessons yet</h3>
                    <p className="text-xs sm:text-sm text-[var(--dim)] max-w-md mx-auto leading-relaxed">
                      Tap the <strong className="text-[var(--ink)]">Save</strong> bookmark icon on any lesson card or inside a lesson to pin tricky concepts, bug hunts, or reference guides right here for one-click review.
                    </p>
                    <button type="button" onClick={onGoToPaths} className="btn-flat text-xs">
                      Explore tracks & bookmark lessons
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="surface-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-2)]">
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
                          <Bookmark className="w-3.5 h-3.5 fill-current text-[var(--pri)]" />
                          <span>
                            {bookmarkedLessons.length} saved{' '}
                            {bookmarkedLessons.length === 1 ? 'lesson' : 'lessons'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--dim)] tabular-nums m-0">
                          {bookmarkedDrillsCount} practice drills ready across your personal study shelf
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            launchRecapSession({
                              label: 'Saved & Bookmarked Recap',
                              subtitle: `${bookmarkedLessons.length} bookmarked ${bookmarkedLessons.length === 1 ? 'lesson' : 'lessons'}`,
                              lessonIds: bookmarkedLessons.map((l) => l.id),
                            })
                          }
                          className="btn-flat text-xs py-1.5 px-3"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-[var(--sky)]" />
                          Recap all saved
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            launchDrillSession({
                              label: 'Saved & Bookmarked Drills',
                              subtitle: `${bookmarkedLessons.length} bookmarked ${bookmarkedLessons.length === 1 ? 'lesson' : 'lessons'}`,
                              lessonIds: bookmarkedLessons.map((l) => l.id),
                            })
                          }
                          className="btn-primary text-xs py-1.5 px-3.5"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Drill all saved
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <AnimatePresence initial={false}>
                        {bookmarkedLessons.map((lesson, i) => {
                          const meta = COURSE_MAP[lesson.course];
                          const modLabel = getModuleLabelForLesson(lesson);
                          const isDone = doneSet.has(lesson.id);
                          const rec = progress.lessons[lesson.id];
                          const inProgress = !isDone && rec && rec.stepIndex > 0;
                          const drills = countDrillsInLesson(lesson);

                          return (
                            <motion.div
                              key={lesson.id}
                              layout
                              initial={{ opacity: 0, y: 8, scale: 0.98 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.94 }}
                              transition={{ delay: Math.min(i * 0.03, 0.16), duration: 0.2 }}
                              whileHover={{ y: -2 }}
                              className="surface-card surface-card-interactive rounded-xl p-4 flex flex-col justify-between gap-3.5 border-[var(--pri)]/30"
                            >
                              <div className="space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="space-y-1 min-w-0">
                                    <div className="text-[11px] font-medium text-[var(--muted)] tabular-nums truncate">
                                      {meta.shortName} · {modLabel}
                                    </div>
                                    <span
                                      className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-md ${
                                        isDone
                                          ? 'bg-[var(--green-soft)] text-[var(--green-dark)] border border-[var(--green)]/30'
                                          : inProgress
                                            ? 'bg-[var(--pri-soft)] text-[var(--pri-text)] border border-[var(--pri)]/30'
                                            : 'bg-[var(--surface-subtle)] text-[var(--dim)] border border-[var(--line)]'
                                      }`}
                                    >
                                      {isDone ? (
                                        <>
                                          <Check className="w-3 h-3 stroke-[2.5]" />
                                          Completed
                                        </>
                                      ) : inProgress ? (
                                        `Step ${Math.min(rec.stepIndex + 1, lesson.steps.length)}/${lesson.steps.length}`
                                      ) : (
                                        'Saved for later'
                                      )}
                                    </span>
                                  </div>

                                  <motion.button
                                    type="button"
                                    whileTap={{ scale: 0.85 }}
                                    onClick={() => toggleBookmark(lesson.id)}
                                    aria-label={`Remove ${lesson.title} from bookmarks`}
                                    title="Remove bookmark"
                                    className="p-1.5 rounded-lg bg-[var(--pri-soft)] border border-[var(--pri)]/30 text-[var(--pri)] hover:bg-[var(--danger-soft)] hover:border-[var(--danger)]/35 hover:text-[var(--danger)] cursor-pointer transition-colors shrink-0"
                                  >
                                    <Bookmark className="w-3.5 h-3.5 fill-current" />
                                  </motion.button>
                                </div>

                                <h3 className="text-sm font-bold text-[var(--ink)] leading-snug">
                                  {lesson.title}
                                </h3>
                                <p className="text-xs text-[var(--dim)] leading-relaxed line-clamp-2">
                                  {lesson.goal}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--line-subtle)]">
                                {onOpenLesson && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenLesson(lesson.id)}
                                    className="btn-primary text-xs py-1.5 px-3 flex-1"
                                  >
                                    <span>{isDone ? 'Open lesson' : inProgress ? 'Resume' : 'Start'}</span>
                                    <ArrowUpRight className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  title="Concept recap"
                                  onClick={() =>
                                    launchRecapSession({
                                      label: lesson.title,
                                      subtitle: `${meta.name} · ${modLabel}`,
                                      lessonIds: [lesson.id],
                                    })
                                  }
                                  className="btn-flat text-xs py-1.5 px-2.5"
                                >
                                  <BookOpen className="w-3.5 h-3.5 text-[var(--sky)]" />
                                </button>
                                {drills > 0 && (
                                  <button
                                    type="button"
                                    title={`Drill this lesson (${drills})`}
                                    onClick={() =>
                                      launchDrillSession({
                                        label: lesson.title,
                                        subtitle: `${meta.name} · ${modLabel}`,
                                        lessonIds: [lesson.id],
                                      })
                                    }
                                    className="btn-flat text-xs py-1.5 px-2.5"
                                  >
                                    <Play className="w-3 h-3 fill-current text-[var(--pri)]" />
                                  </button>
                                )}
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* BY LEARNING PATH */}
            {effectiveScopeTab === 'paths' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {completedPaths.length === 0 ? (
                  <div className="surface-card rounded-xl p-6 text-sm text-[var(--dim)] col-span-full">
                    Complete any lesson inside a Learning Path to review that path here.
                  </div>
                ) : (
                  completedPaths.map((p, i) => {
                    const pct = Math.round((p.completedLessons.length / Math.max(1, p.totalInPath)) * 100);
                    return (
                      <motion.div
                        key={p.pathId}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.04, duration: 0.22 }}
                        whileHover={{ y: -2 }}
                        className="surface-card surface-card-interactive rounded-xl p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
                            <span className="font-code">
                              {p.completedLessons.length}/{p.totalInPath} lessons done
                            </span>
                            <span className="font-code font-semibold text-[var(--green-dark)]">
                              {p.drillCount} drills
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-[var(--ink)]">{p.title}</h3>
                          <p className="text-xs text-[var(--dim)] leading-relaxed">{p.summary}</p>
                          <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden pt-0">
                            <div className="h-full rounded-full progress-fill-live" style={{ width: `${pct}%` }} />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              launchDrillSession({
                                label: p.title,
                                subtitle: `${p.completedLessons.length} completed path lessons`,
                                lessonIds: p.completedLessons.map((l) => l.id),
                              })
                            }
                            className="btn-primary text-xs py-1.5 px-3"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            Drill path
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              launchRecapSession({
                                label: p.title,
                                subtitle: `${p.completedLessons.length} completed path lessons`,
                                lessonIds: p.completedLessons.map((l) => l.id),
                              })
                            }
                            className="btn-flat text-xs py-1.5 px-3"
                          >
                            <BookOpen className="w-3.5 h-3.5 text-[var(--sky)]" />
                            Concept recap
                          </button>
                        </div>
                      </motion.div>
                    );
                  })
                )}
              </div>
            )}

            {/* BY TRACK */}
            {effectiveScopeTab === 'tracks' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {completedTracks.map((t, i) => {
                  const pct = Math.round((t.completedLessons.length / Math.max(1, t.totalLessons)) * 100);
                  return (
                    <motion.div
                      key={t.courseId}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.035, duration: 0.22 }}
                      whileHover={{ y: -2 }}
                      className="surface-card surface-card-interactive rounded-xl p-4 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
                          <span className="font-code">
                            {t.completedLessons.length}/{t.totalLessons} done
                          </span>
                          <span className="font-code font-semibold text-[var(--green-dark)]">{pct}%</span>
                        </div>
                        <h3 className="text-[15px] font-bold text-[var(--ink)]">{t.courseName}</h3>
                        <div className="text-[11px] text-[var(--dim)] tabular-nums">
                          {t.drillCount} quiz & fill-in drills ready
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                          <div className="h-full rounded-full progress-fill-live" style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            launchDrillSession({
                              label: `${t.courseName} Track`,
                              subtitle: `${t.completedLessons.length} completed lessons`,
                              lessonIds: t.completedLessons.map((l) => l.id),
                            })
                          }
                          className="btn-primary text-xs py-1.5 px-3 flex-1"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Review track
                        </button>
                        <button
                          type="button"
                          title="Quick concept recap for this track"
                          onClick={() =>
                            launchRecapSession({
                              label: `${t.courseName} Track`,
                              subtitle: `${t.completedLessons.length} completed lessons`,
                              lessonIds: t.completedLessons.map((l) => l.id),
                            })
                          }
                          className="btn-flat text-xs py-1.5 px-2.5"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-[var(--sky)]" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {/* BY MODULE (Chunks of 6 matching Track Modules) */}
            {effectiveScopeTab === 'modules' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {completedModules.map((m, i) => {
                  const pct = Math.round((m.completedLessons.length / Math.max(1, m.totalInModule)) * 100);
                  return (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.03, 0.18), duration: 0.22 }}
                      whileHover={{ y: -2 }}
                      className="surface-card surface-card-interactive rounded-xl p-4 flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-medium text-[var(--muted)] tabular-nums">
                          <span>{m.courseShortName}</span>
                          <span className="font-code text-[var(--green-dark)] font-semibold">
                            {m.completedLessons.length}/{m.totalInModule} done
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-[var(--ink)]">
                          Module {m.moduleNumber} · Lessons {m.startNum}–{m.endNum}
                        </h3>
                        <p className="text-[11px] text-[var(--dim)] line-clamp-2">
                          {m.completedLessons.map((l) => l.title).join(' · ')}
                        </p>
                        <div className="h-1 rounded-full bg-[var(--surface-subtle)] overflow-hidden pt-0">
                          <div className="h-full rounded-full progress-fill-live" style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            launchDrillSession({
                              label: `${m.courseShortName} · Module ${m.moduleNumber}`,
                              subtitle: `Lessons ${m.startNum}–${m.endNum} (${m.completedLessons.length} completed)`,
                              lessonIds: m.completedLessons.map((l) => l.id),
                            })
                          }
                          className="btn-primary text-xs py-1.5 px-3 flex-1"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Drill ({m.drillCount})
                        </button>
                        <button
                          type="button"
                          title="Quick concept recap for this module"
                          onClick={() =>
                            launchRecapSession({
                              label: `${m.courseShortName} · Module ${m.moduleNumber}`,
                              subtitle: `Lessons ${m.startNum}–${m.endNum}`,
                              lessonIds: m.completedLessons.map((l) => l.id),
                            })
                          }
                          className="btn-flat text-xs py-1.5 px-2.5"
                        >
                          <BookOpen className="w-3.5 h-3.5 text-[var(--sky)]" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}

            {/* BY SPECIFIC LESSONS (Multi-Select Custom Catch-Up Builder) */}
            {effectiveScopeTab === 'lessons' && (
              <div className="space-y-4">
                <div className="surface-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 bg-[var(--surface-2)]">
                  <div className="text-xs text-[var(--dim)] tabular-nums">
                    {customSelectedCount > 0 ? (
                      <span>
                        <strong className="text-[var(--ink)]">{customSelectedCount}</strong>{' '}
                        {customSelectedCount === 1 ? 'lesson' : 'lessons'} selected ({customDrillCount} drills)
                      </span>
                    ) : (
                      <span>Pick any combination of completed lessons to build your own targeted catch-up set.</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedLessonIds(
                          customSelectedCount === completedLessons.length
                            ? []
                            : completedLessons.map((l) => l.id)
                        )
                      }
                      className="btn-flat text-xs py-1.5 px-3"
                    >
                      {customSelectedCount === completedLessons.length ? 'Clear all' : 'Select all'}
                    </button>
                    <button
                      type="button"
                      disabled={customSelectedCount === 0}
                      onClick={() =>
                        launchRecapSession({
                          label: 'Custom Lesson Recap',
                          subtitle: `${customSelectedCount} selected ${customSelectedCount === 1 ? 'lesson' : 'lessons'}`,
                          lessonIds: selectedLessonIds.filter((id) => doneSet.has(id)),
                        })
                      }
                      className="btn-flat text-xs py-1.5 px-3"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[var(--sky)]" />
                      Recap selected
                    </button>
                    <button
                      type="button"
                      disabled={customSelectedCount === 0}
                      onClick={() =>
                        launchDrillSession({
                          label: 'Custom Lesson Review',
                          subtitle: `${customSelectedCount} selected ${customSelectedCount === 1 ? 'lesson' : 'lessons'}`,
                          lessonIds: selectedLessonIds.filter((id) => doneSet.has(id)),
                        })
                      }
                      className="btn-primary text-xs py-1.5 px-3.5"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      Drill selected
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[...completedLessons].reverse().map((lesson, i) => {
                    const checked = selectedLessonIds.includes(lesson.id);
                    const drills = countDrillsInLesson(lesson);
                    const meta = COURSE_MAP[lesson.course];
                    const modLabel = getModuleLabelForLesson(lesson);
                    return (
                      <motion.button
                        key={lesson.id}
                        type="button"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(i * 0.02, 0.16), duration: 0.2 }}
                        whileTap={{ scale: 0.99 }}
                        onClick={() => toggleCustomLesson(lesson.id)}
                        className={`surface-card rounded-xl p-3.5 text-left cursor-pointer transition-all flex items-start gap-3 ${
                          checked
                            ? 'border-[var(--pri)] bg-[var(--pri-soft)]/50'
                            : 'hover:border-[var(--line-strong)]'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4.5 h-4.5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-[var(--pri-btn)] border-[var(--pri-btn)] text-white'
                              : 'bg-[var(--surface)] border-[var(--line-strong)]'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-[10.5px] font-medium text-[var(--muted)] tabular-nums truncate">
                            {meta.shortName} · {modLabel} · {drills} {drills === 1 ? 'drill' : 'drills'}
                          </div>
                          <div className="text-xs font-semibold text-[var(--ink)] leading-snug">
                            {lesson.title}
                          </div>
                          <div className="text-[11px] text-[var(--dim)] line-clamp-1">{lesson.goal}</div>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    );
  }

  // STAGE 2: QUICK CONCEPT RECAP DECK (60-Second Refresher for Returning Learners)
  if (stage === 'recap' && activeSelection) {
    const card = recapCards[recapIdx];
    const recapPct = recapCards.length ? Math.round(((recapIdx + 1) / recapCards.length) * 100) : 100;

    return (
      <div className="max-w-3xl mx-auto px-5 lg:px-8 py-7 space-y-5 overflow-x-clip">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setStage('hub')} className="btn-flat text-xs py-1.5 px-2.5">
              <ArrowLeft className="w-3.5 h-3.5" />
              Change topic
            </button>
            <div>
              <h1 className="text-lg font-bold text-[var(--ink)] tracking-tight">
                Concept Recap · {activeSelection.label}
              </h1>
              <p className="text-xs text-[var(--muted)] tabular-nums">
                Card {Math.min(recapIdx + 1, recapCards.length)} of {recapCards.length} · {activeSelection.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => launchDrillSession(activeSelection)}
            className="btn-primary text-xs py-1.5 px-3.5"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Test me now
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex-1 h-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--line)] overflow-hidden">
            <motion.div
              animate={{ width: `${recapPct}%` }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="h-full rounded-full progress-fill-live"
            />
          </div>
          <span className="text-xs font-code font-semibold text-[var(--green-dark)] tabular-nums">
            {recapPct}%
          </span>
        </div>

        {card && (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${card.lessonId}-${recapIdx}`}
              initial={{ opacity: 0, x: 22 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -18 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="surface-card rounded-2xl p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                <span className="font-semibold text-[var(--pri-text)]">
                  {card.courseName} · {card.moduleLabel} · {card.lessonTitle}
                </span>
                <div className="flex items-center gap-2.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.88 }}
                    onClick={() => toggleBookmark(card.lessonId)}
                    aria-pressed={bookmarkSet.has(card.lessonId)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                      bookmarkSet.has(card.lessonId)
                        ? 'bg-[var(--pri-soft)] border-[var(--pri)]/40 text-[var(--pri-text)]'
                        : 'bg-[var(--surface)] border-[var(--line)] text-[var(--dim)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Bookmark
                      className={`w-3 h-3 ${bookmarkSet.has(card.lessonId) ? 'fill-current text-[var(--pri)]' : ''}`}
                    />
                    <span>{bookmarkSet.has(card.lessonId) ? 'Saved' : 'Save'}</span>
                  </motion.button>
                  {onOpenLesson && (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(card.lessonId)}
                      className="text-xs font-medium text-[var(--sky-deep)] dark:text-[var(--sky)] hover:underline cursor-pointer"
                    >
                      Open full lesson →
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <h2 className="text-xl font-bold text-[var(--ink)] tracking-tight">{card.teach.title}</h2>
                <p className="text-sm text-[var(--dim)] leading-relaxed">{card.teach.text}</p>
              </div>

              {card.teach.vis && <InteractiveVisual vis={card.teach.vis} />}

              {card.teach.code && (
                <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                  <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] text-[11px] font-code text-[var(--muted)]">
                    Key example
                  </div>
                  <pre className="p-4 text-xs overflow-x-auto text-[var(--ink)] leading-relaxed m-0">
                    <code>{card.teach.code}</code>
                  </pre>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[var(--line-subtle)]">
                <button
                  type="button"
                  disabled={recapIdx === 0}
                  onClick={() => setRecapIdx((i) => Math.max(0, i - 1))}
                  className="btn-flat text-xs"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Previous
                </button>

                {recapIdx < recapCards.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setRecapIdx((i) => i + 1)}
                    className="btn-primary text-xs"
                  >
                    Next concept
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => launchDrillSession(activeSelection)}
                    className="btn-primary text-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Start drills on this set
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    );
  }

  // STAGE 4: CELEBRATORY FINISH SCREEN
  if (stage === 'finished' && activeSelection) {
    const pct = deck.length ? Math.round((score / deck.length) * 100) : 100;
    const ringSize = 84;
    const stroke = 6;
    const r = (ringSize - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const offset = circ - (pct / 100) * circ;
    const uniqueMissed = Array.from(new Set(missedLessonIds))
      .map((id) => LESSON_MAP[id])
      .filter((l): l is Lesson => Boolean(l));

    return (
      <div className="max-w-xl mx-auto px-5 py-10 text-center relative overflow-hidden">
        {!reduceMotion && pct >= 50 && <ReviewConfetti />}
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 25 }}
          className="surface-card relative rounded-2xl p-8 space-y-5 border-[var(--green)]/45 overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[var(--green)]/12 via-[var(--pri)]/5 to-transparent"
          />

          <div className="relative mx-auto w-22 h-22 flex items-center justify-center">
            {!reduceMotion && (
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.65, opacity: 0.6 }}
                animate={{ scale: 1.75, opacity: 0 }}
                transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
                className="pointer-events-none absolute inset-2 rounded-3xl border-2 border-[var(--green)]"
              />
            )}
            <motion.div
              initial={{ scale: 0.5, rotate: -12, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.06 }}
              className="relative z-10 w-16 h-16 rounded-2xl bg-[var(--green-soft)] border border-[var(--green)]/40 text-[var(--green-dark)] flex items-center justify-center"
            >
              <Trophy className="w-8 h-8" />
            </motion.div>
          </div>

          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14 }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--green-dark)]"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--pri)]" />
            {activeSelection.label} · Review complete
          </motion.p>

          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 360, damping: 24 }}
            className="relative mx-auto flex items-center justify-center"
            style={{ width: ringSize, height: ringSize }}
          >
            <svg width={ringSize} height={ringSize} className="-rotate-90" aria-hidden="true">
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={r}
                fill="none"
                stroke="var(--line)"
                strokeWidth={stroke}
              />
              <motion.circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={r}
                fill="none"
                stroke="var(--green)"
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={circ}
                initial={{ strokeDashoffset: circ }}
                animate={{ strokeDashoffset: offset }}
                transition={{ delay: 0.25, duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <span className="absolute text-base font-code font-bold text-[var(--ink)] tabular-nums">
              {pct}%
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28 }}
            className="text-2xl font-bold text-[var(--ink)] tracking-tight tabular-nums"
          >
            You got {score} of {deck.length} right
          </motion.h1>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.34 }}
            className="text-sm text-[var(--dim)]"
          >
            Review is purely practice — none of your lesson completions were altered.
          </motion.p>

          {uniqueMissed.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.38 }}
              className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-4 text-left space-y-2.5"
            >
              <div className="text-xs font-semibold text-[var(--ink)]">
                Suggested quick refresher ({uniqueMissed.length}{' '}
                {uniqueMissed.length === 1 ? 'lesson' : 'lessons'}):
              </div>
              <div className="flex flex-wrap gap-2">
                {uniqueMissed.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() =>
                      launchRecapSession({
                        label: l.title,
                        subtitle: COURSE_MAP[l.course].name,
                        lessonIds: [l.id],
                      })
                    }
                    className="btn-flat text-xs py-1 px-2.5"
                  >
                    <BookOpen className="w-3 h-3 text-[var(--pri)]" />
                    Recap “{l.title}”
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.42 }}
            className="flex flex-wrap justify-center gap-3 pt-2"
          >
            <motion.button
              type="button"
              whileHover={{ y: -1.5 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => launchDrillSession(activeSelection)}
              className="btn-primary text-sm"
            >
              <RefreshCw className="w-4 h-4" />
              Shuffle same scope
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setStage('hub')}
              className="btn-flat text-sm"
            >
              Choose another topic
            </motion.button>
          </motion.div>
        </motion.div>
      </div>
    );
  }

  // STAGE 3: ACTIVE INTERACTIVE DRILL SESSION
  const current = deck[idx];
  if (!current || !activeSelection) {
    return (
      <div className="max-w-xl mx-auto px-5 py-10 text-center">
        <div className="surface-card rounded-2xl p-8 space-y-4">
          <p className="text-sm text-[var(--dim)]">No drills available for this selection yet.</p>
          <button type="button" onClick={() => setStage('hub')} className="btn-primary text-sm">
            Back to Review options
          </button>
        </div>
      </div>
    );
  }

  const progressPct = Math.round(((idx + (answered ? 1 : 0)) / deck.length) * 100);

  const handlePickQuiz = (origIdx: number) => {
    if (answered || current.step.t !== 'quiz') return;
    setSelectedQuiz(origIdx);
    setAnswered(true);
    if (origIdx === current.step.correct) {
      setScore((s) => s + 1);
    } else {
      setMissedLessonIds((prev) => [...prev, current.lessonId]);
    }
  };

  const handleCheckFill = (e: React.FormEvent) => {
    e.preventDefault();
    if (answered || current.step.t !== 'fill') return;
    const fillStep = current.step;
    const typed = normalize(fillVal);
    const ok = fillStep.answers.some((a) => {
      if (normalize(a) === typed) return true;
      const full = fillStep.code.replace('___', a);
      return full.split('\n').map(normalize).includes(typed) || normalize(full) === typed;
    });
    setFillOk(ok);
    setAnswered(true);
    if (ok) {
      setScore((s) => s + 1);
    } else {
      setMissedLessonIds((prev) => [...prev, current.lessonId]);
    }
  };

  const handleNext = () => {
    if (idx < deck.length - 1) {
      setIdx((i) => i + 1);
      setAnswered(false);
      setSelectedQuiz(null);
      setFillVal('');
      setFillOk(null);
      setShowRefresher(false);
    } else {
      setStage('finished');
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-5 lg:px-8 py-7 space-y-5 overflow-x-clip">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setStage('hub')}
            className="btn-flat text-xs py-1.5 px-2.5 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Change topic
          </button>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-[var(--ink)] tracking-tight truncate">
              {activeSelection.label}
            </h1>
            <p className="text-xs font-medium text-[var(--muted)] tabular-nums truncate">
              Drill {idx + 1} of {deck.length} · {current.courseName} · {current.moduleLabel} · {current.lessonTitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <motion.button
            type="button"
            whileTap={{ scale: 0.88 }}
            onClick={() => toggleBookmark(current.lessonId)}
            aria-pressed={bookmarkSet.has(current.lessonId)}
            title={bookmarkSet.has(current.lessonId) ? 'Remove lesson bookmark' : 'Bookmark this lesson'}
            className={`btn-flat text-xs py-1.5 px-2.5 ${
              bookmarkSet.has(current.lessonId)
                ? 'border-[var(--pri)]/45 bg-[var(--pri-soft)] text-[var(--pri-text)]'
                : ''
            }`}
          >
            <Bookmark
              className={`w-3.5 h-3.5 ${bookmarkSet.has(current.lessonId) ? 'fill-current text-[var(--pri)]' : ''}`}
            />
          </motion.button>
          <motion.span
            key={score}
            initial={{ scale: 1.2 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 480, damping: 20 }}
            className="px-2.5 py-1.5 rounded-lg bg-[var(--green-soft)] border border-[var(--green)]/35 text-xs font-code font-semibold text-[var(--green-dark)] tabular-nums"
          >
            {score}/{deck.length} right
          </motion.span>
          <button
            type="button"
            onClick={() => launchDrillSession(activeSelection)}
            className="btn-flat text-xs py-1.5 px-2.5"
            title="Shuffle a new set from this scope"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1 h-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--line)] overflow-hidden">
          <motion.div
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="h-full rounded-full progress-fill-live"
          />
        </div>
        <span className="text-xs font-code font-semibold text-[var(--green-dark)] tabular-nums">
          {progressPct}%
        </span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={`${roundSeed}-${current.id}-${idx}`}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -18 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="surface-card rounded-2xl overflow-hidden"
        >
          <div className="p-6 space-y-5">
            {/* Inline Quick Concept Refresher Toggle for Returning Learners */}
            {current.refresher && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowRefresher((v) => !v)}
                  className="text-xs font-semibold text-[var(--sky-deep)] dark:text-[var(--sky)] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[var(--pri)]" />
                  {showRefresher ? 'Hide concept refresher' : 'Rusty? Peek at the lesson concept'}
                </button>
                <AnimatePresence initial={false}>
                  {showRefresher && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="rounded-xl p-3.5 bg-[var(--surface-2)] border border-[var(--line)] space-y-1.5 text-xs">
                        <div className="font-semibold text-[var(--ink)]">{current.refresher.title}</div>
                        <p className="text-[var(--dim)] leading-relaxed m-0">{current.refresher.text}</p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {current.step.t === 'quiz' ? (
              <>
                <h2 className="text-lg font-bold text-[var(--ink)] tracking-tight">{current.step.q}</h2>
                {current.step.code && (
                  <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                    <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] text-[11px] font-code text-[var(--muted)]">
                      Code snippet
                    </div>
                    <pre className="p-4 text-[13px] overflow-x-auto text-[var(--ink)] leading-relaxed m-0">
                      <code>{current.step.code}</code>
                    </pre>
                  </div>
                )}
                <div className="space-y-2.5">
                  {(current.shuffledOrder || []).map((origIdx, dispIdx) => {
                    const text = current.step.t === 'quiz' ? current.step.options[origIdx] : '';
                    const isCorrect = current.step.t === 'quiz' && origIdx === current.step.correct;
                    const isPicked = selectedQuiz === origIdx;
                    return (
                      <motion.button
                        key={origIdx}
                        type="button"
                        disabled={answered}
                        initial={{ opacity: 0, y: 7 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: dispIdx * 0.04, duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                        whileHover={!answered ? { x: 3 } : undefined}
                        whileTap={!answered ? { scale: 0.99 } : undefined}
                        onClick={() => handlePickQuiz(origIdx)}
                        className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                          answered && isCorrect
                            ? 'animate-success-glow bg-[var(--green-soft)] border-[var(--green)] text-[var(--green-dark)]'
                            : answered && isPicked && !isCorrect
                              ? 'animate-shake bg-[var(--danger-soft)] border-[var(--danger)] text-[var(--danger)]'
                              : 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-hover)] text-[var(--ink)]'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <span className="w-6 h-6 rounded-md bg-[var(--surface-subtle)] border border-[var(--line)] text-[var(--dim)] text-xs font-code font-semibold flex items-center justify-center shrink-0">
                            {String.fromCharCode(65 + dispIdx)}
                          </span>
                          <span>{text}</span>
                        </span>
                        {answered && isCorrect && (
                          <motion.span
                            initial={{ scale: 0.4, rotate: -15, opacity: 0 }}
                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                            className="inline-flex shrink-0"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </motion.span>
                        )}
                        {answered && isPicked && !isCorrect && (
                          <motion.span
                            initial={{ scale: 0.5, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 480, damping: 22 }}
                            className="inline-flex shrink-0"
                          >
                            <XCircle className="w-4 h-4" />
                          </motion.span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
                {answered && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                    className="rounded-xl p-4 bg-[var(--surface-2)] border border-[var(--line)] text-sm text-[var(--ink)]"
                  >
                    <strong className="font-semibold">Why:</strong> {current.step.why}
                  </motion.div>
                )}
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold text-[var(--ink)] tracking-tight">{current.step.q}</h2>
                <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                  <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] text-[11px] font-code text-[var(--muted)]">
                    Live code slot
                  </div>
                  <pre className="p-4 text-[13px] overflow-x-auto text-[var(--ink)] m-0 leading-relaxed">
                    <code>
                      {current.step.code.split('___').map((part, i, arr) => (
                        <React.Fragment key={i}>
                          {part}
                          {i < arr.length - 1 && (
                            <span
                              className={`inline-block px-2 py-0.5 mx-0.5 rounded-md border font-semibold ${
                                answered
                                  ? fillOk
                                    ? 'animate-success-glow bg-[var(--green-soft)] border-[var(--green)] text-[var(--green-dark)]'
                                    : 'bg-[var(--danger-soft)] border-[var(--danger)] text-[var(--danger)]'
                                  : fillVal.trim()
                                    ? 'bg-[var(--pri-soft)] border-[var(--pri)] text-[var(--pri-text)]'
                                    : 'bg-[var(--surface)] border-dashed border-[var(--sky)] text-[var(--sky-deep)] dark:text-[var(--sky)]'
                              }`}
                            >
                              {fillVal.trim() || '___'}
                            </span>
                          )}
                        </React.Fragment>
                      ))}
                    </code>
                  </pre>
                </div>
                {current.step.choices && current.step.choices.length >= 2 && (
                  <div className="flex flex-wrap gap-2">
                    {current.step.choices.map((choice, cIdx) => {
                      const active = fillVal.trim() === choice;
                      return (
                        <button
                          key={`${cIdx}-${choice}`}
                          type="button"
                          disabled={answered}
                          onClick={() => setFillVal(choice)}
                          className={`px-3 py-2 rounded-lg border font-code text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[var(--pri-soft)] border-[var(--pri)] text-[var(--pri-text)]'
                              : 'bg-[var(--surface)] border-[var(--line-strong)] text-[var(--ink)] hover:border-[var(--pri)] hover:bg-[var(--surface-hover)]'
                          }`}
                        >
                          {choice}
                        </button>
                      );
                    })}
                  </div>
                )}
                <form onSubmit={handleCheckFill} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={fillVal}
                    disabled={answered}
                    onChange={(e) => setFillVal(e.target.value)}
                    placeholder="Tap a block above or type the missing piece"
                    className="flex-1 px-3.5 py-2.5 rounded-lg border border-[var(--line)] focus:border-[var(--sky)] focus:outline-none font-code text-sm bg-[var(--surface)] text-[var(--ink)] placeholder:text-[var(--muted)]"
                  />
                  <button type="submit" disabled={answered || !fillVal.trim()} className="btn-primary text-sm">
                    Check
                  </button>
                </form>
                {answered && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                    className={`rounded-xl p-4 text-sm border ${
                      fillOk
                        ? 'bg-[var(--green-soft)] text-[var(--green-dark)] border-[var(--green)]/40'
                        : 'animate-shake bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/35'
                    }`}
                  >
                    <strong className="block font-semibold mb-0.5">
                      {fillOk ? 'Correct' : `Answer: ${current.step.answers[0]}`}
                    </strong>
                    {current.step.why}
                  </motion.div>
                )}
              </>
            )}

            {answered && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06, duration: 0.2 }}
                className="flex items-center justify-between gap-2 pt-1"
              >
                {onOpenLesson ? (
                  <button
                    type="button"
                    onClick={() => onOpenLesson(current.lessonId)}
                    className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                  >
                    Revisit full lesson
                  </button>
                ) : (
                  <span />
                )}
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={handleNext}
                  className="btn-primary group text-sm"
                >
                  {idx === deck.length - 1 ? 'See results' : 'Next drill'}
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </motion.button>
              </motion.div>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function ReviewConfetti() {
  const colors = ['#e54d2e', '#10b981', '#0ea5e9', '#f59e0b', '#6366f1'];
  const pieces = Array.from({ length: 28 }, (_, i) => ({
    id: i,
    color: colors[i % colors.length],
    left: `${6 + ((i * 31) % 88)}%`,
    tx: `${((i % 9) - 4) * 22}px`,
    rot: `${160 + ((i * 51) % 380)}deg`,
    delay: `${(i % 6) * 45}ms`,
    dur: `${1150 + (i % 3) * 180}ms`,
  }));

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-64 overflow-hidden z-20">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece absolute top-2 w-2 h-2.5 rounded-[2px]"
          style={
            {
              left: p.left,
              backgroundColor: p.color,
              animationDelay: p.delay,
              '--tx': p.tx,
              '--rot': p.rot,
              '--dur': p.dur,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
