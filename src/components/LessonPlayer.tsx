import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  Flame,
  HelpCircle,
  Lightbulb,
  PenLine,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Terminal,
  Trophy,
  XCircle,
} from 'lucide-react';
import { COURSE_MAP } from '../data/curriculumMeta';
import { LESSONS_BY_COURSE } from '../data/lessons';
import { useProgress } from '../context/ProgressContext';
import { isPythonWarm, runCode } from '../lib/codeRunner';
import { saveLastActivity } from '../lib/lastActivity';
import type { Lesson, LessonStep, StepAnswer } from '../types/course';
import { InteractiveVisual } from './InteractiveVisual';

export interface ActiveTutorContext {
  lessonTitle?: string;
  courseName?: string;
  stepType?: string;
  stepPrompt?: string;
  userCode?: string;
  lastOutput?: string;
  lastError?: string;
}

interface LessonPlayerProps {
  lesson: Lesson;
  onClose: () => void;
  onOpenLesson: (lessonId: string) => void;
  onContextChange: (ctx: ActiveTutorContext) => void;
  onProgressPct?: (pct: number) => void;
}

function normalizeFill(s: string): string {
  return s.trim().replace(/\s+/g, ' ');
}

function buildShuffledIndices(length: number, seedStr: string): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let i = arr.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    const j = Math.abs(h) % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function LessonPlayer({
  lesson,
  onClose,
  onOpenLesson,
  onContextChange,
  onProgressPct,
}: LessonPlayerProps) {
  const {
    progress,
    reduceMotion,
    openLessonRecord,
    saveStepProgress,
    completeLesson,
    resetLesson,
    uncompleteLesson,
    toggleBookmark,
  } = useProgress();

  const course = COURSE_MAP[lesson.course];
  const savedRecord = progress.lessons[lesson.id];
  const isAlreadyDone = progress.done.includes(lesson.id);
  const isBookmarked = progress.bookmarks.includes(lesson.id);

  const [stepIdx, setStepIdx] = useState<number>(() => {
    // Reopening a completed lesson starts cleanly at Step 1 so the learner can review all saved answers in order
    if (isAlreadyDone) return 0;
    if (savedRecord && savedRecord.stepIndex < lesson.steps.length) {
      return savedRecord.stepIndex;
    }
    return 0;
  });
  const [direction, setDirection] = useState<1 | -1>(1);
  const [showCompleteScreen, setShowCompleteScreen] = useState(false);
  const [renderNonce, setRenderNonce] = useState(() => String(Date.now()));
  const [pulseNext, setPulseNext] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [runPulseKey, setRunPulseKey] = useState(0);
  const [celebrationKey, setCelebrationKey] = useState(0);

  // Per-step interactive state
  const [selectedQuiz, setSelectedQuiz] = useState<number | null>(null);
  const [fillInput, setFillInput] = useState('');
  const [fillFeedback, setFillFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [codeValue, setCodeValue] = useState('');
  const [running, setRunning] = useState(false);
  const [loadingPy, setLoadingPy] = useState(false);
  const [runOut, setRunOut] = useState('');
  const [runErr, setRunErr] = useState('');
  const [practiceStatus, setPracticeStatus] = useState<'idle' | 'pass' | 'fail'>('idle');
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);
  const [tryChecks, setTryChecks] = useState<boolean[]>([]);
  const [trySkipped, setTrySkipped] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<number | null>(null);

  const step: LessonStep | undefined = lesson.steps[stepIdx];
  const savedAnswer: StepAnswer | undefined = savedRecord?.answers?.[String(stepIdx)];

  useEffect(() => {
    openLessonRecord(lesson.id);
  }, [lesson.id, openLessonRecord]);

  // Remember exact lesson + step so returning learners can press Continue and pick right up
  useEffect(() => {
    saveLastActivity({
      kind: 'lesson',
      tab: lesson.course,
      title: lesson.title,
      subtitle: `${course.name} · Step ${Math.min(stepIdx + 1, lesson.steps.length)} of ${lesson.steps.length}`,
      contextLabel: `${course.shortName} · ${lesson.kind}`,
      lessonId: lesson.id,
      stepIndex: stepIdx,
      totalSteps: lesson.steps.length,
    });
  }, [course.name, course.shortName, lesson.course, lesson.id, lesson.kind, lesson.steps.length, lesson.title, stepIdx]);

  useEffect(() => {
    if (!onProgressPct) return;
    if (showCompleteScreen) {
      onProgressPct(100);
    } else {
      const pct = Math.round((stepIdx / Math.max(1, lesson.steps.length)) * 100);
      onProgressPct(pct);
    }
  }, [lesson.steps.length, onProgressPct, showCompleteScreen, stepIdx]);

  useEffect(() => {
    if (!step) return;
    setRunning(false);
    setLoadingPy(false);
    setRunOut('');
    setRunErr('');
    setShowHint(false);
    setShowSolution(false);
    setPulseNext(false);
    setCopiedCmd(null);

    const ans = progress.lessons[lesson.id]?.answers?.[String(stepIdx)];
    const completedFallback = isAlreadyDone && !ans;

    if (step.t === 'quiz') {
      setSelectedQuiz(ans?.ok || completedFallback ? step.correct : null);
    } else if (step.t === 'fill') {
      setFillInput(ans?.value || (completedFallback ? step.answers[0] || '' : ''));
      setFillFeedback(ans?.ok || completedFallback ? { ok: true, msg: step.why } : null);
    } else if (step.t === 'practice' || step.t === 'web') {
      setCodeValue(ans?.code || (completedFallback ? step.solution : step.starter));
      setPracticeStatus(ans?.ok || completedFallback ? 'pass' : 'idle');
    } else if (step.t === 'teach') {
      setCodeValue(step.code || '');
    } else if (step.t === 'try') {
      setTryChecks(step.checklist.map(() => Boolean((ans?.ok && !ans?.skipped) || completedFallback)));
      setTrySkipped(Boolean(ans?.skipped));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id, stepIdx, renderNonce]);

  useEffect(() => {
    if (!step) return;
    const promptText =
      step.t === 'teach'
        ? `${step.title}: ${step.text}`
        : step.t === 'quiz'
          ? step.q
          : step.t === 'fill'
            ? `${step.q}\n${step.code}`
            : step.text;

    onContextChange({
      lessonTitle: `${lesson.kind}: ${lesson.title}`,
      courseName: course.name,
      stepType: step.t,
      stepPrompt: promptText,
      userCode: step.t === 'practice' || step.t === 'web' || step.t === 'teach' ? codeValue : fillInput,
      lastOutput: runOut,
      lastError: runErr,
    });
  }, [codeValue, course.name, fillInput, lesson, onContextChange, runErr, runOut, step]);

  const quizOrder = useMemo(() => {
    if (!step || step.t !== 'quiz') return [];
    return buildShuffledIndices(step.options.length, `${lesson.id}-${stepIdx}-${renderNonce}`);
  }, [lesson.id, renderNonce, step, stepIdx]);

  const canContinue = useMemo(() => {
    if (!step) return false;
    if (isAlreadyDone) return true;
    if (step.t === 'teach') return true;
    if (step.t === 'quiz') return selectedQuiz === step.correct || Boolean(savedAnswer?.ok);
    if (step.t === 'fill') return Boolean(fillFeedback?.ok) || Boolean(savedAnswer?.ok);
    if (step.t === 'practice' || step.t === 'web') return practiceStatus === 'pass' || Boolean(savedAnswer?.ok);
    if (step.t === 'try') return trySkipped || (tryChecks.length > 0 && tryChecks.every(Boolean)) || Boolean(savedAnswer?.ok);
    return false;
  }, [fillFeedback?.ok, isAlreadyDone, practiceStatus, savedAnswer?.ok, selectedQuiz, step, tryChecks, trySkipped]);

  const triggerReadyPulse = () => {
    setPulseNext(false);
    requestAnimationFrame(() => setPulseNext(true));
  };

  const handleQuizPick = (origIdx: number) => {
    if (!step || step.t !== 'quiz') return;
    setSelectedQuiz(origIdx);
    if (origIdx === step.correct) {
      saveStepProgress(lesson.id, stepIdx, { ok: true, value: step.options[origIdx] });
      triggerReadyPulse();
    } else {
      setShakeKey((k) => k + 1);
    }
  };

  const handleFillCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!step || step.t !== 'fill') return;
    const typed = normalizeFill(fillInput);
    const blankMatches = step.answers.some((a) => normalizeFill(a) === typed);
    const fullLineMatches = step.answers.some((a) => {
      const filledFull = step.code.replace('___', a);
      return filledFull.split('\n').map(normalizeFill).includes(typed) || normalizeFill(filledFull) === typed;
    });

    if (blankMatches || fullLineMatches) {
      setFillFeedback({ ok: true, msg: step.why });
      saveStepProgress(lesson.id, stepIdx, { ok: true, value: fillInput.trim() });
      triggerReadyPulse();
    } else {
      setShakeKey((k) => k + 1);
      setFillFeedback({
        ok: false,
        msg: 'Not quite yet — check spelling, quotes, or capitalization and try again.',
      });
    }
  };

  const handleRunTeachDemo = async () => {
    if (!step || step.t !== 'teach' || !step.code || step.lang === 'none' || step.lang === 'html') return;
    const lang = step.lang === 'js' ? 'js' : 'py';
    setRunning(true);
    setRunErr('');
    if (lang === 'py' && !isPythonWarm()) setLoadingPy(true);
    const res = await runCode(lang, codeValue);
    setLoadingPy(false);
    setRunning(false);
    setRunOut(res.stdout);
    setRunErr(res.err);
    setRunPulseKey((k) => k + 1);
  };

  const handleRunPractice = async () => {
    if (!step || step.t !== 'practice') return;
    const lang = step.lang === 'js' ? 'js' : 'py';
    setRunning(true);
    setRunErr('');
    setRunOut('');
    if (lang === 'py' && !isPythonWarm()) setLoadingPy(true);

    const combined = step.check ? `${codeValue}\n${step.check}` : codeValue;
    const res = await runCode(lang, combined);
    setLoadingPy(false);
    setRunning(false);
    setRunOut(res.stdout);
    setRunErr(res.err);
    setRunPulseKey((k) => k + 1);

    const passed = !res.err && res.stdout.trim() === step.expected.trim();
    if (passed) {
      setPracticeStatus('pass');
      saveStepProgress(lesson.id, stepIdx, { ok: true, code: codeValue });
      triggerReadyPulse();
    } else {
      setPracticeStatus('fail');
      setShakeKey((k) => k + 1);
    }
  };

  const handleCheckWeb = () => {
    if (!step || step.t !== 'web') return;
    const allMatch = step.must.every((pattern) => new RegExp(pattern, 'is').test(codeValue));
    if (allMatch) {
      setPracticeStatus('pass');
      saveStepProgress(lesson.id, stepIdx, { ok: true, code: codeValue });
      triggerReadyPulse();
    } else {
      setPracticeStatus('fail');
      setShakeKey((k) => k + 1);
    }
  };

  const handleToggleTry = (idx: number) => {
    if (!step || step.t !== 'try') return;
    const next = tryChecks.map((v, i) => (i === idx ? !v : v));
    setTryChecks(next);
    if (next.every(Boolean)) {
      saveStepProgress(lesson.id, stepIdx, { ok: true, skipped: false });
      triggerReadyPulse();
    }
  };

  const handleSkipTry = () => {
    if (!step || step.t !== 'try') return;
    setTrySkipped(true);
    saveStepProgress(lesson.id, stepIdx, { ok: true, skipped: true });
    triggerReadyPulse();
  };

  const handleContinue = () => {
    if (stepIdx < lesson.steps.length - 1) {
      setDirection(1);
      const nextIdx = stepIdx + 1;
      setStepIdx(nextIdx);
      saveStepProgress(lesson.id, nextIdx);
    } else {
      completeLesson(lesson.id);
      setShowCompleteScreen(true);
    }
  };

  const handleBack = () => {
    if (stepIdx > 0) {
      setDirection(-1);
      const prevIdx = stepIdx - 1;
      setStepIdx(prevIdx);
      saveStepProgress(lesson.id, prevIdx);
    }
  };

  const handleStartOver = () => {
    resetLesson(lesson.id, isAlreadyDone);
    setDirection(-1);
    setShowCompleteScreen(false);
    setStepIdx(0);
    setRenderNonce(String(Date.now()));
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = codeValue.slice(0, start) + '  ' + codeValue.slice(end);
      setCodeValue(updated);
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  const courseLessons = LESSONS_BY_COURSE[lesson.course] || [];
  const currentCourseIndex = courseLessons.findIndex((l) => l.id === lesson.id);
  const nextLessonInCourse =
    currentCourseIndex >= 0 && currentCourseIndex < courseLessons.length - 1
      ? courseLessons[currentCourseIndex + 1]
      : null;

  if (showCompleteScreen) {
    const completedInCourse = courseLessons.filter(
      (l) => l.id === lesson.id || progress.done.includes(l.id)
    ).length;
    const trackPct = courseLessons.length
      ? Math.round((completedInCourse / courseLessons.length) * 100)
      : 100;
    const moduleIndex = currentCourseIndex >= 0 ? Math.floor(currentCourseIndex / 6) : 0;
    const moduleLessons = courseLessons.slice(moduleIndex * 6, moduleIndex * 6 + 6);
    const moduleCompleted =
      moduleLessons.length > 0 &&
      moduleLessons.every((l) => l.id === lesson.id || progress.done.includes(l.id));

    return (
      <div className="max-w-2xl mx-auto px-5 py-10 sm:py-12 text-center relative overflow-hidden">
        {!reduceMotion && <ConfettiBurst key={celebrationKey} />}

        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 26 }}
          className="surface-card relative rounded-2xl p-7 sm:p-9 space-y-6 border-[var(--green)]/45 overflow-hidden"
        >
          {/* Subtle top celebratory gradient glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[var(--green)]/12 via-[var(--pri)]/5 to-transparent"
          />

          {/* Interactive Trophy Emblem with expanding shockwave halos & drawn checkmark */}
          <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
            {!reduceMotion && (
              <>
                <motion.span
                  key={`ring-a-${celebrationKey}`}
                  aria-hidden="true"
                  initial={{ scale: 0.65, opacity: 0.65 }}
                  animate={{ scale: 1.75, opacity: 0 }}
                  transition={{ duration: 1.05, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute inset-2 rounded-3xl border-2 border-[var(--green)]"
                />
                <motion.span
                  key={`ring-b-${celebrationKey}`}
                  aria-hidden="true"
                  initial={{ scale: 0.65, opacity: 0.55 }}
                  animate={{ scale: 2.05, opacity: 0 }}
                  transition={{ duration: 1.25, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute inset-2 rounded-3xl border border-[var(--pri)]"
                />
                <SyntaxCelebrateBurst key={`syn-${celebrationKey}`} />
              </>
            )}

            <motion.button
              type="button"
              onClick={() => setCelebrationKey((k) => k + 1)}
              title="Click to replay celebration!"
              aria-label="Replay celebration animation"
              initial={{ scale: 0.45, rotate: -14, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.06 }}
              whileHover={{ scale: 1.07, rotate: 3 }}
              whileTap={{ scale: 0.94 }}
              className="relative z-10 w-18 h-18 rounded-2xl bg-[var(--green-soft)] border border-[var(--green)]/45 text-[var(--green-dark)] flex items-center justify-center shadow-sm cursor-pointer"
            >
              <Trophy className="w-9 h-9" />
              {/* Animated SVG check seal */}
              <motion.span
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 460, damping: 20, delay: 0.28 }}
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-[var(--green)] text-white flex items-center justify-center shadow-sm border-2 border-[var(--surface)]"
              >
                <svg viewBox="0 0 16 16" className="w-3.5 h-3.5" fill="none" aria-hidden="true">
                  <motion.path
                    d="M3.2 8.4L6.5 11.6L12.8 4.8"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.4, delay: 0.36, ease: [0.16, 1, 0.3, 1] }}
                  />
                </svg>
              </motion.span>
            </motion.button>
          </div>

          {/* Staggered Celebration Copy */}
          <div className="space-y-2 relative z-10">
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.14, duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--green-dark)]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--pri)]" />
              {course.name} · {lesson.kind} complete
            </motion.p>
            <motion.h1
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="text-2xl sm:text-[28px] font-bold text-[var(--ink)] tracking-tight"
            >
              Completed “{lesson.title}”
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.26, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="text-sm text-[var(--dim)] max-w-md mx-auto leading-relaxed"
            >
              Great momentum — your answers are saved and this lesson is locked in as complete.
            </motion.p>
          </div>

          {/* Celebratory Spring-Physics Module Completion Ribbon */}
          {moduleCompleted && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 20, delay: 0.24 }}
              className="relative z-10 rounded-xl border border-[var(--green)]/45 bg-[var(--green-soft)] px-4 py-3.5 space-y-2.5 text-left"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--green-dark)]">
                  <Trophy className="w-4 h-4" />
                  Module {moduleIndex + 1} Complete! ({moduleLessons.length}/{moduleLessons.length} lessons)
                </span>
                <span className="font-code text-[11px] text-[var(--dim)] tabular-nums">
                  {course.shortName} · Lessons {moduleIndex * 6 + 1}–{moduleIndex * 6 + moduleLessons.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {moduleLessons.map((ml, mIdx) => (
                  <motion.div
                    key={ml.id}
                    initial={{ scale: 0.35, opacity: 0, y: 6 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    transition={{
                      type: 'spring',
                      stiffness: 440,
                      damping: 18,
                      delay: 0.3 + mIdx * 0.055,
                    }}
                    title={ml.title}
                    className="flex-1 h-6 rounded-md bg-[var(--green)] text-white font-code text-[10.5px] font-bold flex items-center justify-center gap-1 shadow-xs"
                  >
                    <Check className="w-3 h-3 stroke-[3]" />
                    <span>{String(moduleIndex * 6 + mIdx + 1).padStart(2, '0')}</span>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {/* Staggered Celebratory Stat Tiles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left relative z-10">
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: 0.32, type: 'spring', stiffness: 360, damping: 24 }}
              whileHover={{ y: -2 }}
              className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-3.5 space-y-1"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-[var(--muted)]">
                <span>Steps mastered</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--green)]" />
              </div>
              <div className="text-lg font-bold font-code text-[var(--ink)] tabular-nums">
                {lesson.steps.length}/{lesson.steps.length}
              </div>
              <div className="text-[11px] text-[var(--green-dark)] font-medium">100% cleared</div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: 0.4, type: 'spring', stiffness: 360, damping: 24 }}
              whileHover={{ y: -2 }}
              className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-3.5 space-y-1"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-[var(--muted)]">
                <span>Active streak</span>
                <Flame className="w-3.5 h-3.5 text-[var(--pri)] animate-flame" />
              </div>
              <div className="text-lg font-bold font-code text-[var(--ink)] tabular-nums">
                {progress.streak} {progress.streak === 1 ? 'day' : 'days'}
              </div>
              <div className="text-[11px] text-[var(--pri-text)] font-medium">24-hour window active</div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: 0.48, type: 'spring', stiffness: 360, damping: 24 }}
              whileHover={{ y: -2 }}
              className="rounded-xl bg-[var(--surface-2)] border border-[var(--line)] p-3.5 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-[var(--muted)]">
                <span>{course.shortName} track</span>
                <span className="font-code font-semibold text-[var(--green-dark)] tabular-nums">
                  {trackPct}%
                </span>
              </div>
              <div className="text-sm font-bold font-code text-[var(--ink)] tabular-nums">
                {completedInCourse}/{courseLessons.length} lessons
              </div>
              <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${trackPct}%` }}
                  transition={{ delay: 0.56, duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full rounded-full progress-fill-live"
                />
              </div>
            </motion.div>
          </div>

          {/* Staggered Action CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.54, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-wrap items-center justify-center gap-3 pt-2 relative z-10"
          >
            {nextLessonInCourse && (
              <motion.button
                type="button"
                whileHover={{ y: -1.5 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  setShowCompleteScreen(false);
                  setStepIdx(0);
                  setRenderNonce(String(Date.now()));
                  onOpenLesson(nextLessonInCourse.id);
                }}
                className="btn-primary group text-sm px-5 py-2.5"
              >
                <span>Next: {nextLessonInCourse.title}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </motion.button>
            )}
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => toggleBookmark(lesson.id)}
              aria-pressed={isBookmarked}
              className={`btn-flat text-sm px-4 py-2.5 ${
                isBookmarked ? 'border-[var(--pri)]/45 bg-[var(--pri-soft)] text-[var(--pri-text)]' : ''
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current text-[var(--pri)]' : ''}`} />
              {isBookmarked ? 'Bookmarked' : 'Bookmark lesson'}
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={onClose}
              className="btn-flat text-sm px-4 py-2.5"
            >
              Back to {course.name}
            </motion.button>
          </motion.div>
        </motion.div>
      </div>
    );
  }

  if (!step) return null;

  return (
    <div className="flex flex-col min-h-[calc(100vh-60px)]">
      {/* Main scrollable step canvas with sleek directional slide transitions */}
      <div className="flex-1 max-w-4xl w-full mx-auto px-5 lg:px-8 py-6 pb-28 space-y-4 overflow-x-clip">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[var(--muted)] tabular-nums">
          <span>
            {course.name} · {lesson.kind} · {lesson.title}
          </span>
          <div className="flex items-center gap-2.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              onClick={() => toggleBookmark(lesson.id)}
              aria-pressed={isBookmarked}
              title={isBookmarked ? 'Remove from Saved & Bookmarked' : 'Bookmark this lesson for quick review'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                isBookmarked
                  ? 'bg-[var(--pri-soft)] border-[var(--pri)]/40 text-[var(--pri-text)]'
                  : 'bg-[var(--surface)] border-[var(--line)] text-[var(--dim)] hover:text-[var(--ink)] hover:border-[var(--line-strong)]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current text-[var(--pri)]' : ''}`} />
              <span>{isBookmarked ? 'Saved' : 'Save'}</span>
            </motion.button>
            <span className="font-code">
              Step {stepIdx + 1} / {lesson.steps.length}
              {isAlreadyDone ? ' · Completed' : ''}
            </span>
          </div>
        </div>

        {/* Visual Interactive Step Journey with smooth gliding active pill */}
        <nav aria-label="Lesson steps" className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {lesson.steps.map((s, idx) => {
            const reached = isAlreadyDone || idx <= Math.max(stepIdx, savedRecord?.stepIndex || 0);
            const answeredOk = Boolean(savedRecord?.answers?.[String(idx)]?.ok) || (s.t === 'teach' && idx < stepIdx);
            const isCurrent = idx === stepIdx;
            const StepIcon =
              s.t === 'teach'
                ? BookOpen
                : s.t === 'quiz'
                  ? HelpCircle
                  : s.t === 'fill'
                    ? PenLine
                    : s.t === 'try'
                      ? Terminal
                      : Code2;
            const label =
              s.t === 'teach'
                ? 'Concept'
                : s.t === 'quiz'
                  ? 'Quiz'
                  : s.t === 'fill'
                    ? 'Fill'
                    : s.t === 'web'
                      ? 'HTML/CSS'
                      : s.t === 'try'
                        ? 'Try'
                        : 'Practice';

            return (
              <React.Fragment key={idx}>
                <motion.button
                  type="button"
                  disabled={!reached}
                  whileHover={reached && !isCurrent ? { y: -1 } : undefined}
                  whileTap={reached ? { scale: 0.96 } : undefined}
                  onClick={() => {
                    if (!reached || idx === stepIdx) return;
                    setDirection(idx > stepIdx ? 1 : -1);
                    setStepIdx(idx);
                    saveStepProgress(lesson.id, idx);
                  }}
                  className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isCurrent
                      ? 'border-transparent text-[var(--ink)]'
                      : answeredOk
                        ? 'bg-[var(--green-soft)] border-[var(--green)]/35 text-[var(--green-dark)] cursor-pointer'
                        : reached
                          ? 'bg-[var(--surface-2)] border-[var(--line)] text-[var(--dim)] hover:text-[var(--ink)] cursor-pointer'
                          : 'bg-transparent border-[var(--line-subtle)] text-[var(--muted)]/70 cursor-not-allowed'
                  }`}
                >
                  {isCurrent && (
                    <motion.span
                      layoutId="lessonStepActivePill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-[var(--surface)] border border-[var(--pri)] shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {answeredOk && !isCurrent ? (
                      <motion.span
                        initial={{ scale: 0.5, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                        className="inline-flex"
                      >
                        <Check className="w-3 h-3 stroke-[2.5]" />
                      </motion.span>
                    ) : (
                      <StepIcon className={`w-3 h-3 ${isCurrent ? 'text-[var(--pri)]' : ''}`} />
                    )}
                    <span>{label}</span>
                  </span>
                </motion.button>
                {idx < lesson.steps.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={`h-px flex-1 min-w-3 transition-colors duration-300 ${
                      answeredOk ? 'bg-[var(--green)]/60' : 'bg-[var(--line)]'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </nav>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${lesson.id}-${stepIdx}-${renderNonce}`}
            initial={{ opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -18 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="surface-card rounded-2xl overflow-hidden"
          >
            <div className="p-6 lg:p-7 space-y-5">
              {/* TEACH STEP */}
              {step.t === 'teach' && (
                <>
                  <div className="space-y-2">
                    <h1 className="text-xl lg:text-2xl font-bold text-[var(--ink)] tracking-tight">
                      {step.title}
                    </h1>
                    <p className="text-[15px] text-[var(--dim)] leading-relaxed max-w-2xl">{step.text}</p>
                  </div>

                  {step.vis && <InteractiveVisual vis={step.vis} />}

                  {step.code && step.lang === 'html' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                        <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] flex items-center gap-2 text-[11px] font-code text-[var(--muted)]">
                          <span>index.html</span>
                        </div>
                        <pre className="p-4 text-xs overflow-x-auto text-[var(--ink)] leading-relaxed m-0">
                          <code>{step.code}</code>
                        </pre>
                      </div>
                      <div className="border border-[var(--line)] rounded-xl overflow-hidden bg-white">
                        <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line)] text-[11px] font-semibold text-[var(--dim)]">
                          Live rendered output
                        </div>
                        <iframe
                          title="HTML demo preview"
                          sandbox=""
                          srcDoc={step.code}
                          className="w-full h-40 border-0 bg-white"
                        />
                      </div>
                    </div>
                  )}

                  {step.code && step.lang !== 'html' && (
                    <div className="space-y-2.5">
                      <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
                        <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] flex items-center justify-between gap-2">
                          <span className="text-[11px] font-code font-semibold text-[var(--muted)]">
                            {step.lang === 'none'
                              ? 'example.txt'
                              : step.lang === 'js'
                                ? 'example.js · Editable'
                                : 'example.py · Editable'}
                          </span>
                          {step.lang !== 'none' && (
                            <button
                              type="button"
                              onClick={() => void handleRunTeachDemo()}
                              disabled={running}
                              className="btn-flat text-[11px] py-1 px-2.5"
                            >
                              <Play className="w-3 h-3 fill-current text-[var(--pri)]" />
                              {loadingPy ? 'Loading Python...' : running ? 'Running...' : 'Run live'}
                            </button>
                          )}
                        </div>
                        {step.lang !== 'none' ? (
                          <textarea
                            aria-label="Example code editor"
                            value={codeValue}
                            onChange={(e) => setCodeValue(e.target.value)}
                            onKeyDown={handleEditorKeyDown}
                            rows={Math.max(3, Math.min(10, codeValue.split('\n').length + 1))}
                            spellCheck={false}
                            className="code-editor w-full bg-transparent focus:outline-none p-4 text-[13px] text-[var(--ink)] leading-relaxed resize-y block"
                          />
                        ) : (
                          <pre className="p-4 text-[13px] overflow-x-auto text-[var(--ink)] leading-relaxed m-0">
                            <code>{step.code}</code>
                          </pre>
                        )}
                      </div>

                      <AnimatePresence mode="wait">
                        {(runOut || runErr) && (
                          <motion.div
                            key={`teach-out-${runPulseKey}`}
                            initial={{ opacity: 0, y: 6, scale: 0.99 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            className="bg-[var(--console-bg)] text-[var(--console-ink)] border border-[var(--line)] rounded-xl p-4 text-xs font-code space-y-1"
                          >
                            {runOut && <pre className="m-0 whitespace-pre-wrap">{runOut}</pre>}
                            {runErr && <pre className="m-0 whitespace-pre-wrap text-red-400">{runErr}</pre>}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </>
              )}

              {/* QUIZ STEP */}
              {step.t === 'quiz' && (
                <>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--pri-text)]">Quick check</p>
                    <h1 className="text-xl font-bold text-[var(--ink)] tracking-tight">{step.q}</h1>
                  </div>

                  <div className="space-y-2.5">
                    {quizOrder.map((origIdx, displayIdx) => {
                      const optText = step.options[origIdx];
                      const picked = selectedQuiz === origIdx;
                      const isCorrect = origIdx === step.correct;
                      const showCorrect = picked && isCorrect;
                      const showWrong = picked && !isCorrect;

                      return (
                        <motion.button
                          key={`${origIdx}-${showWrong ? shakeKey : 0}`}
                          type="button"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            delay: displayIdx * 0.045,
                            duration: 0.24,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          whileHover={{ x: 3 }}
                          whileTap={{ scale: 0.99 }}
                          onClick={() => handleQuizPick(origIdx)}
                          className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                            showCorrect
                              ? 'animate-success-glow bg-[var(--green-soft)] border-[var(--green)] text-[var(--green-dark)]'
                              : showWrong
                                ? 'animate-shake bg-[var(--danger-soft)] border-[var(--danger)] text-[var(--danger)]'
                                : 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-hover)] text-[var(--ink)]'
                          }`}
                        >
                          <span className="flex items-center gap-3">
                            <span
                              className={`w-6 h-6 rounded-md text-xs font-code font-semibold flex items-center justify-center shrink-0 transition-colors ${
                                showCorrect
                                  ? 'bg-[var(--green)] text-white'
                                  : showWrong
                                    ? 'bg-[var(--danger)] text-white'
                                    : 'bg-[var(--surface-subtle)] text-[var(--dim)] border border-[var(--line)]'
                              }`}
                            >
                              {String.fromCharCode(65 + displayIdx)}
                            </span>
                            <span>{optText}</span>
                          </span>
                          {showCorrect && (
                            <motion.span
                              initial={{ scale: 0.4, rotate: -15, opacity: 0 }}
                              animate={{ scale: 1, rotate: 0, opacity: 1 }}
                              transition={{ type: 'spring', stiffness: 520, damping: 20 }}
                              className="inline-flex shrink-0"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </motion.span>
                          )}
                          {showWrong && (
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

                  <AnimatePresence mode="wait">
                    {selectedQuiz !== null && (
                      <motion.div
                        key={`fb-${selectedQuiz}`}
                        initial={{ opacity: 0, y: 8, scale: 0.985 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                        className={`rounded-xl p-4 text-sm leading-relaxed border ${
                          selectedQuiz === step.correct
                            ? 'bg-[var(--green-soft)] text-[var(--green-dark)] border-[var(--green)]/40'
                            : 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/35'
                        }`}
                      >
                        <strong className="block font-semibold mb-0.5">
                          {selectedQuiz === step.correct ? 'Correct' : 'Not quite — try another option'}
                        </strong>
                        {selectedQuiz === step.correct
                          ? step.why
                          : 'Think carefully about what the code actually executes and try again.'}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}

              {/* FILL-IN-THE-BLANK STEP */}
              {step.t === 'fill' && (
                <>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--pri-text)]">Fill in the blank</p>
                    <h1 className="text-xl font-bold text-[var(--ink)] tracking-tight">{step.q}</h1>
                  </div>

                  <LiveFillCodePreview
                    template={step.code}
                    value={fillInput}
                    status={fillFeedback ? (fillFeedback.ok ? 'ok' : 'err') : 'idle'}
                  />

                  <form
                    onSubmit={handleFillCheck}
                    className={`flex flex-col sm:flex-row gap-3 ${fillFeedback && !fillFeedback.ok ? 'animate-shake' : ''}`}
                    key={`fill-form-${fillFeedback && !fillFeedback.ok ? shakeKey : 0}`}
                  >
                    <input
                      type="text"
                      value={fillInput}
                      onChange={(e) => {
                        setFillInput(e.target.value);
                        if (fillFeedback && !fillFeedback.ok) setFillFeedback(null);
                      }}
                      placeholder="Type the missing piece (or the full completed line)"
                      aria-label="Fill in the blank answer"
                      className="flex-1 px-3.5 py-2.5 rounded-lg border border-[var(--line)] focus:border-[var(--sky)] focus:outline-none font-code text-sm bg-[var(--surface)] text-[var(--ink)] placeholder:text-[var(--muted)]"
                    />
                    <button type="submit" className="btn-primary text-sm">
                      Check answer
                    </button>
                  </form>

                  <AnimatePresence>
                    {fillFeedback && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`rounded-xl p-4 text-sm border ${
                          fillFeedback.ok
                            ? 'bg-[var(--green-soft)] text-[var(--green-dark)] border-[var(--green)]/40'
                            : 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/35'
                        }`}
                      >
                        <strong className="block font-semibold mb-0.5">
                          {fillFeedback.ok ? 'Correct' : 'Try again'}
                        </strong>
                        {fillFeedback.msg}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}

              {/* PRACTICE (PYTHON / JS) STEP */}
              {step.t === 'practice' && (
                <>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--pri-text)]">
                      Hands-on practice · {step.lang === 'js' ? 'JavaScript' : 'Python'}
                    </p>
                    <h1 className="text-lg lg:text-xl font-bold text-[var(--ink)] tracking-tight">{step.text}</h1>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--muted)]">Editor</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCodeValue(step.starter);
                            setPracticeStatus('idle');
                            setRunOut('');
                            setRunErr('');
                          }}
                          className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                        >
                          Reset starter
                        </button>
                      </div>
                      <textarea
                        aria-label="Practice code editor"
                        value={codeValue}
                        onChange={(e) => setCodeValue(e.target.value)}
                        onKeyDown={handleEditorKeyDown}
                        rows={10}
                        spellCheck={false}
                        className="code-editor w-full bg-[var(--code-bg)] border border-[var(--code-border)] focus:border-[var(--sky)] focus:outline-none rounded-xl p-4 text-[13px] text-[var(--ink)] leading-relaxed resize-y"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleRunPractice()}
                          disabled={running}
                          className="btn-primary text-xs sm:text-sm"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          {loadingPy ? 'Starting Python 3 (one-time)...' : running ? 'Running...' : 'Run & check'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowHint((h) => !h)}
                          className="btn-flat text-xs"
                        >
                          <Lightbulb className="w-3.5 h-3.5 text-[var(--pri)]" />
                          {showHint ? 'Hide hint' : 'Hint'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowSolution((s) => !s)}
                          className="btn-flat text-xs"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          {showSolution ? 'Hide solution' : 'Solution'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold text-[var(--muted)] flex items-center gap-1.5">
                        <Terminal className="w-3.5 h-3.5" />
                        Console output
                      </div>
                      <div className="bg-[var(--console-bg)] text-[var(--console-ink)] border border-[var(--line)] rounded-xl p-4 min-h-[175px] text-xs font-code space-y-2">
                        {loadingPy && (
                          <p className="text-sky-300 m-0">
                            Loading the in-browser Python 3 engine for the first time — future runs will be instant...
                          </p>
                        )}
                        {!loadingPy && !runOut && !runErr && (
                          <p className="text-slate-400 m-0">Click “Run & check” to execute your code.</p>
                        )}
                        {(runOut || runErr) && (
                          <motion.div
                            key={`prac-out-${runPulseKey}`}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                            className="space-y-1.5"
                          >
                            {runOut && <pre className="m-0 whitespace-pre-wrap">{runOut}</pre>}
                            {runErr && <pre className="m-0 whitespace-pre-wrap text-red-400">{runErr}</pre>}
                          </motion.div>
                        )}
                      </div>

                      <AnimatePresence mode="wait">
                        {practiceStatus === 'pass' && (
                          <motion.div
                            key="prac-pass"
                            initial={{ opacity: 0, y: 6, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                            className="animate-success-glow rounded-xl p-3.5 bg-[var(--green-soft)] border border-[var(--green)]/45 text-xs sm:text-sm text-[var(--green-dark)] font-medium flex items-center gap-2"
                          >
                            <motion.span
                              initial={{ scale: 0.4, rotate: -20 }}
                              animate={{ scale: 1, rotate: 0 }}
                              transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                              className="inline-flex shrink-0"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </motion.span>
                            Passed — expected output matched.
                          </motion.div>
                        )}

                        {practiceStatus === 'fail' && (
                          <motion.div
                            key={`fail-${shakeKey}`}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="animate-shake rounded-xl p-3.5 bg-[var(--danger-soft)] border border-[var(--danger)]/35 text-xs text-[var(--danger)] space-y-1"
                          >
                            <strong className="block font-semibold">Output does not match yet</strong>
                            <div>
                              Expected:{' '}
                              <code className="bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] px-1.5 py-0.5 rounded font-semibold">
                                {step.expected}
                              </code>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  <AnimatePresence>
                    {showHint && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="rounded-xl p-4 bg-[var(--surface-2)] border border-[var(--line)] text-sm text-[var(--ink)]">
                          <strong className="font-semibold">Hint:</strong> {step.hint}
                        </div>
                      </motion.div>
                    )}

                    {showSolution && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="rounded-xl p-4 bg-[var(--code-bg)] border border-[var(--code-border)] space-y-2">
                          <div className="flex items-center justify-between">
                            <strong className="text-xs font-semibold text-[var(--ink)]">Suggested solution</strong>
                            <button
                              type="button"
                              onClick={() => setCodeValue(step.solution)}
                              className="text-xs font-semibold text-[var(--pri-text)] hover:underline cursor-pointer"
                            >
                              Copy into editor
                            </button>
                          </div>
                          <pre className="m-0 text-xs font-code text-[var(--ink)] overflow-x-auto">{step.solution}</pre>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}

              {/* WEB (HTML & CSS) STEP */}
              {step.t === 'web' && (
                <>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--pri-text)]">Hands-on HTML & CSS</p>
                    <h1 className="text-lg lg:text-xl font-bold text-[var(--ink)] tracking-tight">{step.text}</h1>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--muted)]">HTML / CSS editor</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCodeValue(step.starter);
                            setPracticeStatus('idle');
                          }}
                          className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                        >
                          Reset starter
                        </button>
                      </div>
                      <textarea
                        aria-label="HTML and CSS editor"
                        value={codeValue}
                        onChange={(e) => setCodeValue(e.target.value)}
                        onKeyDown={handleEditorKeyDown}
                        rows={10}
                        spellCheck={false}
                        className="code-editor w-full bg-[var(--code-bg)] border border-[var(--code-border)] focus:border-[var(--sky)] focus:outline-none rounded-xl p-4 text-[13px] text-[var(--ink)] leading-relaxed resize-y"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={handleCheckWeb} className="btn-primary text-xs sm:text-sm">
                          <Check className="w-3.5 h-3.5" />
                          Check page
                        </button>
                        <button type="button" onClick={() => setShowHint((h) => !h)} className="btn-flat text-xs">
                          <Lightbulb className="w-3.5 h-3.5 text-[var(--pri)]" />
                          {showHint ? 'Hide hint' : 'Hint'}
                        </button>
                        <button type="button" onClick={() => setShowSolution((s) => !s)} className="btn-flat text-xs">
                          <Eye className="w-3.5 h-3.5" />
                          {showSolution ? 'Hide solution' : 'Solution'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <div className="text-xs font-semibold text-[var(--muted)]">
                        Live preview (sandboxed, no scripts)
                      </div>
                      <div className="border border-[var(--line)] rounded-xl overflow-hidden bg-white h-[230px]">
                        <iframe
                          title="Live HTML preview"
                          sandbox=""
                          srcDoc={codeValue}
                          className="w-full h-full border-0 bg-white"
                        />
                      </div>

                      <AnimatePresence mode="wait">
                        {practiceStatus === 'pass' && (
                          <motion.div
                            key="web-pass"
                            initial={{ opacity: 0, y: 6, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                            className="animate-success-glow rounded-xl p-3.5 bg-[var(--green-soft)] border border-[var(--green)]/45 text-xs sm:text-sm text-[var(--green-dark)] font-medium flex items-center gap-2"
                          >
                            <motion.span
                              initial={{ scale: 0.4, rotate: -20 }}
                              animate={{ scale: 1, rotate: 0 }}
                              transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                              className="inline-flex shrink-0"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </motion.span>
                            Passed — all required elements and styles are in place.
                          </motion.div>
                        )}

                        {practiceStatus === 'fail' && (
                          <motion.div
                            key={`wfail-${shakeKey}`}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            className="animate-shake rounded-xl p-3.5 bg-[var(--danger-soft)] border border-[var(--danger)]/35 text-xs text-[var(--danger)]"
                          >
                            <strong className="font-semibold">Missing something:</strong> Double-check the instructions or open the Hint below.
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  <AnimatePresence>
                    {showHint && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="rounded-xl p-4 bg-[var(--surface-2)] border border-[var(--line)] text-sm text-[var(--ink)]">
                          <strong className="font-semibold">Hint:</strong> {step.hint}
                        </div>
                      </motion.div>
                    )}

                    {showSolution && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="rounded-xl p-4 bg-[var(--code-bg)] border border-[var(--code-border)] space-y-2">
                          <div className="flex items-center justify-between">
                            <strong className="text-xs font-semibold text-[var(--ink)]">Suggested solution</strong>
                            <button
                              type="button"
                              onClick={() => setCodeValue(step.solution)}
                              className="text-xs font-semibold text-[var(--pri-text)] hover:underline cursor-pointer"
                            >
                              Copy into editor
                            </button>
                          </div>
                          <pre className="m-0 text-xs font-code text-[var(--ink)] overflow-x-auto">{step.solution}</pre>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}

              {/* TRY ON YOUR PC STEP */}
              {step.t === 'try' && (
                <>
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[var(--pri-text)]">Try it on your machine</p>
                    <h1 className="text-lg lg:text-xl font-bold text-[var(--ink)] tracking-tight">{step.text}</h1>
                  </div>

                  <div className="space-y-2">
                    {step.commands.map((cmd, i) => (
                      <motion.div
                        key={cmd}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.05, duration: 0.22 }}
                        className="flex items-center justify-between gap-2 bg-[var(--console-bg)] text-[var(--console-ink)] border border-[var(--line)] rounded-xl px-4 py-3 text-xs font-code"
                      >
                        <code className="overflow-x-auto">{cmd}</code>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.92 }}
                          onClick={() => {
                            void navigator.clipboard?.writeText(cmd);
                            setCopiedCmd(i);
                            setTimeout(() => setCopiedCmd(null), 1500);
                          }}
                          className="text-slate-300 hover:text-white inline-flex items-center gap-1 shrink-0 cursor-pointer font-sans font-medium"
                        >
                          <AnimatePresence mode="wait" initial={false}>
                            {copiedCmd === i ? (
                              <motion.span
                                key="copied"
                                initial={{ scale: 0.6, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.6, opacity: 0 }}
                                transition={{ duration: 0.14 }}
                                className="inline-flex items-center gap-1 text-emerald-400"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Copied</span>
                              </motion.span>
                            ) : (
                              <motion.span
                                key="copy"
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.8, opacity: 0 }}
                                transition={{ duration: 0.14 }}
                                className="inline-flex items-center gap-1"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </motion.button>
                      </motion.div>
                    ))}
                  </div>

                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-semibold text-[var(--muted)]">
                      Check off each item as you try it (or skip for now):
                    </p>
                    {step.checklist.map((item, idx) => (
                      <motion.label
                        key={item}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.045, duration: 0.22 }}
                        whileHover={{ x: 2 }}
                        whileTap={{ scale: 0.99 }}
                        className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer text-sm font-medium transition-colors ${
                          tryChecks[idx]
                            ? 'bg-[var(--green-soft)] border-[var(--green)]/45 text-[var(--green-dark)]'
                            : 'bg-[var(--surface-2)] border-[var(--line)] hover:border-[var(--line-strong)] text-[var(--ink)]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(tryChecks[idx])}
                          onChange={() => handleToggleTry(idx)}
                          className="mt-0.5 w-4 h-4 accent-[var(--pri-btn)]"
                        />
                        <span>{item}</span>
                      </motion.label>
                    ))}
                  </div>

                  {!canContinue && (
                    <div>
                      <button type="button" onClick={handleSkipTry} className="btn-flat text-xs">
                        <SkipForward className="w-3.5 h-3.5" />
                        Skip checklist for now
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Fixed Frosted Studio Bottom Action Footer */}
      <footer className="fixed bottom-0 left-0 right-0 bg-[var(--header-bg)] backdrop-blur-md border-t border-[var(--line)] z-20 transition-colors duration-200">
        <div className="max-w-4xl mx-auto px-5 lg:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBack}
              disabled={stepIdx === 0}
              className="btn-flat text-xs sm:text-[13px]"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <button
              type="button"
              onClick={handleStartOver}
              className="btn-flat text-xs sm:text-[13px]"
              title="Restart this lesson from Step 1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Start over</span>
            </button>
            {isAlreadyDone && (
              <button
                type="button"
                onClick={() => uncompleteLesson(lesson.id)}
                className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] px-2 py-1 cursor-pointer hidden md:inline transition-colors"
              >
                Mark not done
              </button>
            )}
          </div>

          <motion.button
            type="button"
            onClick={handleContinue}
            disabled={!canContinue}
            whileHover={canContinue ? { y: -1 } : undefined}
            whileTap={canContinue ? { scale: 0.97 } : undefined}
            className={`btn-primary group text-xs sm:text-sm px-5 ${pulseNext ? 'animate-ready-pulse' : ''}`}
          >
            {stepIdx === lesson.steps.length - 1 ? (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Finish lesson</span>
              </>
            ) : (
              <span>Continue</span>
            )}
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </motion.button>
        </div>
      </footer>
    </div>
  );
}

function ConfettiBurst() {
  const colors = ['#e54d2e', '#10b981', '#0ea5e9', '#f59e0b', '#6366f1', '#ec4899'];
  const pieces = Array.from({ length: 36 }, (_, i) => {
    const left = `${4 + ((i * 29) % 92)}%`;
    const tx = `${((i % 9) - 4) * 26}px`;
    const rot = `${180 + ((i * 53) % 420)}deg`;
    const delay = `${(i % 7) * 42}ms`;
    const dur = `${1150 + (i % 4) * 180}ms`;
    const isCircle = i % 5 === 0;
    const isRibbon = i % 3 === 0;
    return { id: i, color: colors[i % colors.length], left, tx, rot, delay, dur, isCircle, isRibbon };
  });

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden z-20">
      {pieces.map((p) => (
        <span
          key={p.id}
          className={`confetti-piece absolute top-2 ${
            p.isCircle ? 'w-2 h-2 rounded-full' : p.isRibbon ? 'w-1.5 h-3.5 rounded-[2px]' : 'w-2 h-2.5 rounded-[2px]'
          }`}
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

function SyntaxCelebrateBurst() {
  const tokens = ['{ }', '=>', '✓', '</>', 'fn', '01', '++', 'λ', '[]', '()'];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
      {tokens.map((tok, i) => {
        const angle = (i / tokens.length) * Math.PI * 2;
        const dist = 58 + (i % 3) * 18;
        const tx = Math.cos(angle) * dist;
        const ty = Math.sin(angle) * dist;
        return (
          <motion.span
            key={i}
            initial={{ x: 0, y: 0, scale: 0.35, opacity: 1 }}
            animate={{ x: tx, y: ty, scale: 1, opacity: 0 }}
            transition={{ duration: 0.95, delay: 0.08 + (i % 3) * 0.04, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute font-code text-[11px] font-bold ${
              i % 3 === 0
                ? 'text-[var(--green)]'
                : i % 3 === 1
                  ? 'text-[var(--pri)]'
                  : 'text-[var(--sky)]'
            }`}
          >
            {tok}
          </motion.span>
        );
      })}
    </div>
  );
}

function LiveFillCodePreview({
  template,
  value,
  status,
}: {
  template: string;
  value: string;
  status: 'idle' | 'ok' | 'err';
}) {
  const parts = template.split('___');
  const displayVal = value.trim() ? value : '___';

  return (
    <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
      <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] flex items-center justify-between text-[11px] font-code text-[var(--muted)]">
        <span>Live code slot</span>
        <span>{value.trim() ? 'Previewing your input' : 'Waiting for missing piece'}</span>
      </div>
      <pre className="p-4 text-[13px] overflow-x-auto text-[var(--ink)] leading-relaxed m-0">
        <code>
          {parts.map((part, i) => (
            <React.Fragment key={i}>
              {part}
              {i < parts.length - 1 && (
                <motion.span
                  key={`${status}-${displayVal}`}
                  initial={{ scale: 0.92 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 24 }}
                  className={`inline-block px-2 py-0.5 mx-0.5 rounded-md border font-semibold transition-colors ${
                    status === 'ok'
                      ? 'animate-success-glow bg-[var(--green-soft)] border-[var(--green)] text-[var(--green-dark)]'
                      : status === 'err'
                        ? 'bg-[var(--danger-soft)] border-[var(--danger)] text-[var(--danger)]'
                        : value.trim()
                          ? 'bg-[var(--pri-soft)] border-[var(--pri)] text-[var(--pri-text)]'
                          : 'bg-[var(--surface)] border-dashed border-[var(--sky)] text-[var(--sky-deep)] dark:text-[var(--sky)]'
                  }`}
                >
                  {displayVal}
                </motion.span>
              )}
            </React.Fragment>
          ))}
        </code>
      </pre>
    </div>
  );
}
