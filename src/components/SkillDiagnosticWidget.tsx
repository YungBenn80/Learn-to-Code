import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Compass,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import { COURSE_MAP } from '../data/curriculumMeta';
import { LESSONS_BY_COURSE } from '../data/lessons';
import { useProgress } from '../context/ProgressContext';
import { getTabUnlockState } from '../lib/progression';
import type { CourseId, TabId } from '../types/course';

const DIAGNOSTIC_STORAGE_KEY = 'learn_to_code_skill_diagnostic_v1';

interface DiagnosticQuestion {
  id: string;
  tier: string;
  codeLang: string;
  code: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const DIAGNOSTIC_QUESTIONS: DiagnosticQuestion[] = [
  {
    id: 'diag-logic',
    tier: '1 · Core Logic',
    codeLang: 'Python',
    code: `total = 0\nfor n in [2, 5, 8]:\n    if n > 4:\n        total += n\nprint(total)`,
    prompt: 'What does this Python snippet print?',
    options: ['15', '13', '8', '5'],
    correctIndex: 1,
    explanation: 'Only numbers greater than 4 (5 and 8) are added to total, so it prints 13.',
  },
  {
    id: 'diag-async',
    tier: '2 · Frontend & Async JS',
    codeLang: 'JavaScript',
    code: `async function loadUser() {\n  const res = await fetch('/api/user');\n  const user = res.json();\n  return user.name;\n}`,
    prompt: 'Why does user.name evaluate to undefined here?',
    options: [
      'fetch() cannot parse JSON responses',
      'res.json() returns a Promise and needs await',
      'async functions cannot return object properties',
      'The endpoint path must start with https://',
    ],
    correctIndex: 1,
    explanation: 'res.json() reads the response stream asynchronously — use const user = await res.json().',
  },
  {
    id: 'diag-sec',
    tier: '3 · Backend & Security',
    codeLang: 'Node / SQL',
    code: `app.get('/users', (req, res) => {\n  const sql = \`SELECT * FROM users WHERE email = '\${req.query.email}'\`;\n  db.query(sql);\n});`,
    prompt: 'What is the primary security risk in this API route?',
    options: [
      'Missing CSS sanitization (XSS)',
      'SQL injection from unparameterized user input',
      'Browser CORS preflight timeout',
      'Memory leak from using const inside a route',
    ],
    correctIndex: 1,
    explanation: 'Interpolating req.query.email directly into SQL allows query tampering. Always pass parameters separately ($1).',
  },
];

interface PlacementRecommendation {
  levelLabel: string;
  headline: string;
  summary: string;
  primaryTab: TabId;
  primaryLabel: string;
  secondaryTab?: TabId;
  secondaryLabel?: string;
}

interface SavedDiagnosticResult {
  score: number;
  answers: number[];
  completedAt: number;
}

function loadSavedDiagnostic(): SavedDiagnosticResult | null {
  try {
    const raw = localStorage.getItem(DIAGNOSTIC_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDiagnosticResult>;
    if (
      typeof parsed.score === 'number' &&
      Array.isArray(parsed.answers) &&
      parsed.answers.length === DIAGNOSTIC_QUESTIONS.length
    ) {
      return {
        score: Math.max(0, Math.min(DIAGNOSTIC_QUESTIONS.length, parsed.score)),
        answers: parsed.answers.map((n) => (typeof n === 'number' ? n : -1)),
        completedAt: typeof parsed.completedAt === 'number' ? parsed.completedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveDiagnosticResult(result: SavedDiagnosticResult): void {
  try {
    localStorage.setItem(DIAGNOSTIC_STORAGE_KEY, JSON.stringify(result));
  } catch {
    // ignore storage errors
  }
}

function computePlacement(answers: number[]): PlacementRecommendation {
  const q1Ok = answers[0] === DIAGNOSTIC_QUESTIONS[0].correctIndex;
  const q2Ok = answers[1] === DIAGNOSTIC_QUESTIONS[1].correctIndex;
  const q3Ok = answers[2] === DIAGNOSTIC_QUESTIONS[2].correctIndex;
  const score = (q1Ok ? 1 : 0) + (q2Ok ? 1 : 0) + (q3Ok ? 1 : 0);

  if (score === 3) {
    return {
      levelLabel: 'Advanced · Full-Stack & Security Ready',
      headline: 'You have strong full-stack & security instincts',
      summary:
        'Jump straight into the Backend & APIs module (with the live REST Playground) or test your defenses in the Security Audit Lab.',
      primaryTab: 'security',
      primaryLabel: 'Open Security Audit Lab',
      secondaryTab: 'backend',
      secondaryLabel: 'Go to Backend & APIs',
    };
  }

  if (score === 2) {
    if (!q3Ok) {
      return {
        levelLabel: 'Intermediate · Frontend & Async Ready',
        headline: 'Solid coding & async JavaScript foundations',
        summary:
          'You are ready to build stateful UIs in React or jump into Backend & APIs to harden routes and parameterized SQL queries.',
        primaryTab: 'react',
        primaryLabel: 'Jump to React Module',
        secondaryTab: 'backend',
        secondaryLabel: 'Jump to Backend & APIs',
      };
    }
    return {
      levelLabel: 'Intermediate · Web & Backend Ready',
      headline: 'Sharp logic & security awareness — polish async JS',
      summary:
        'Jump into the JavaScript module to master Promises, fetch, and async/await before moving into full-stack apps.',
      primaryTab: 'js',
      primaryLabel: 'Jump to JavaScript Module',
      secondaryTab: 'backend',
      secondaryLabel: 'Preview Backend & APIs',
    };
  }

  if (score === 1) {
    if (q1Ok) {
      return {
        levelLabel: 'Builder · Syntax Ready',
        headline: 'You already read loops & conditionals comfortably',
        summary:
          'Skip the very first syntax drills and jump into HTML & CSS or JavaScript to start building interactive browser pages.',
        primaryTab: 'web',
        primaryLabel: 'Jump to HTML & CSS Module',
        secondaryTab: 'js',
        secondaryLabel: 'Jump to JavaScript',
      };
    }
    return {
      levelLabel: 'Returning Learner · Core Refresher',
      headline: 'Quick core logic refresher recommended',
      summary:
        'A fast pass through Python Basics Module 1 will sharpen loops, conditionals, and reading execution flow in minutes.',
      primaryTab: 'python',
      primaryLabel: 'Start Python Module 1',
      secondaryTab: 'web',
      secondaryLabel: 'Explore HTML & CSS',
    };
  }

  return {
    levelLabel: 'Fresh Starter · Foundations First',
    headline: 'Start cleanly at Module 1 — zero prior code needed',
    summary:
      'Begin with Python Basics Lesson 01. Guided Sequence Lock will unlock each new track smoothly as your confidence grows.',
    primaryTab: 'python',
    primaryLabel: 'Start Lesson 01 in Python',
  };
}

interface SkillDiagnosticWidgetProps {
  onSelectTab: (tab: TabId) => void;
  onOpenLesson: (lessonId: string) => void;
}

export function SkillDiagnosticWidget({
  onSelectTab,
  onOpenLesson,
}: SkillDiagnosticWidgetProps) {
  const { progress, guidedMode, setGuidedMode, reduceMotion } = useProgress();
  const [savedResult, setSavedResult] = useState<SavedDiagnosticResult | null>(loadSavedDiagnostic);
  const [expanded, setExpanded] = useState(false);
  const [phase, setPhase] = useState<'quiz' | 'result'>(() => (loadSavedDiagnostic() ? 'result' : 'quiz'));
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState<number[]>(() => savedResult?.answers ?? [-1, -1, -1]);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  const doneSet = useMemo(() => new Set(progress.done), [progress.done]);
  const activePlacement = useMemo(
    () => (savedResult ? computePlacement(savedResult.answers) : computePlacement(answers)),
    [answers, savedResult]
  );

  const currentQuestion = DIAGNOSTIC_QUESTIONS[stepIdx];
  const score = savedResult ? savedResult.score : answers.filter((a, i) => a === DIAGNOSTIC_QUESTIONS[i].correctIndex).length;

  const startFreshQuiz = () => {
    setAnswers([-1, -1, -1]);
    setStepIdx(0);
    setSelectedOption(null);
    setPhase('quiz');
    setExpanded(true);
  };

  const handleChooseOption = (optIdx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(optIdx);
    const nextAnswers = [...answers];
    nextAnswers[stepIdx] = optIdx;
    setAnswers(nextAnswers);
  };

  const handleAdvance = () => {
    if (stepIdx + 1 < DIAGNOSTIC_QUESTIONS.length) {
      setStepIdx((i) => i + 1);
      setSelectedOption(null);
      return;
    }
    const finalScore = answers.filter((a, i) => a === DIAGNOSTIC_QUESTIONS[i].correctIndex).length;
    const record: SavedDiagnosticResult = {
      score: finalScore,
      answers,
      completedAt: Date.now(),
    };
    setSavedResult(record);
    saveDiagnosticResult(record);
    setPhase('result');
  };

  const handleJumpToModule = (targetTab: TabId) => {
    const unlock = getTabUnlockState(targetTab, doneSet, guidedMode);
    if (!unlock.unlocked) {
      // Returning learner tested into an advanced module — unlock it smoothly without hitting a gate
      setGuidedMode(false);
    }

    // If jumping to Python Foundations and learner hasn't started yet, open first incomplete lesson cleanly
    if (targetTab === 'python' && doneSet.size === 0) {
      const firstPy = LESSONS_BY_COURSE.python?.[0];
      if (firstPy) {
        onOpenLesson(firstPy.id);
        return;
      }
    }

    onSelectTab(targetTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const primaryNeedsUnlock =
    guidedMode && !getTabUnlockState(activePlacement.primaryTab, doneSet, guidedMode).unlocked;

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className="surface-card rounded-2xl overflow-hidden border-[var(--line)]"
      aria-label="3-Question Skill Diagnostic Quiz"
    >
      {/* Compact Header Bar (Always Visible at Top of HomeView) */}
      <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 bg-[var(--surface)]">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              savedResult
                ? 'bg-[var(--green-soft)] border-[var(--green)]/35 text-[var(--green-dark)]'
                : 'bg-[var(--pri-soft)] border-[var(--pri)]/30 text-[var(--pri-text)]'
            }`}
          >
            {savedResult ? <Target className="w-5 h-5" /> : <Compass className="w-5 h-5" />}
          </div>

          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="font-semibold text-[var(--ink)]">
                {savedResult ? 'Skill placement ready' : '3-question skill check'}
              </span>
              <span aria-hidden="true" className="text-[var(--muted)]">·</span>
              <span className="font-code text-[11px] font-semibold text-[var(--pri-text)]">
                {savedResult
                  ? `${savedResult.score}/3 · ${activePlacement.levelLabel}`
                  : '30 sec · Instant module jump'}
              </span>
            </div>
            <p className="text-xs text-[var(--dim)] leading-relaxed truncate sm:whitespace-normal">
              {savedResult
                ? activePlacement.headline
                : 'Returning learner or already know some code? Answer 3 quick code questions to jump straight to the right module.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {savedResult && !expanded && (
            <motion.button
              type="button"
              whileHover={{ y: -1, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
              onClick={() => handleJumpToModule(activePlacement.primaryTab)}
              className="btn-primary text-xs px-3.5 py-2 whitespace-nowrap"
            >
              {activePlacement.primaryLabel}
              <ArrowRight className="w-3.5 h-3.5" />
            </motion.button>
          )}

          {savedResult ? (
            <button
              type="button"
              onClick={() => {
                if (expanded) {
                  setExpanded(false);
                } else {
                  setPhase('result');
                  setExpanded(true);
                }
              }}
              aria-expanded={expanded}
              className="btn-flat text-xs px-3 py-2 whitespace-nowrap"
            >
              <span>{expanded ? 'Hide details' : 'View placement'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
              />
            </button>
          ) : (
            <motion.button
              type="button"
              whileHover={{ y: -1, scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
              onClick={() => {
                if (expanded) {
                  setExpanded(false);
                } else {
                  startFreshQuiz();
                }
              }}
              aria-expanded={expanded}
              className={expanded ? 'btn-flat text-xs px-3.5 py-2 whitespace-nowrap' : 'btn-primary text-xs px-4 py-2 whitespace-nowrap'}
            >
              {expanded ? (
                <>
                  <span>Close check</span>
                  <ChevronDown className="w-3.5 h-3.5 rotate-180" />
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Test my level</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </motion.button>
          )}
        </div>
      </div>

      {/* Expandable Interactive 3-Question Body */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            key="diagnostic-body"
            initial={reduceMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-[var(--line-subtle)] bg-[var(--surface-2)]/65"
          >
            <div className="p-5">
              <AnimatePresence mode="wait">
                {phase === 'quiz' ? (
                  <motion.div
                    key={currentQuestion.id}
                    initial={reduceMotion ? false : { opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="space-y-4"
                  >
                    {/* Step indicator & progress dots */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--ink)]">{currentQuestion.tier}</span>
                        <span aria-hidden="true" className="text-[var(--muted)]">·</span>
                        <span className="font-code text-[11px] text-[var(--muted)]">
                          {currentQuestion.codeLang}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5" aria-hidden="true">
                          {DIAGNOSTIC_QUESTIONS.map((q, idx) => {
                            const answered = answers[idx] !== -1;
                            const isCurrent = idx === stepIdx;
                            return (
                              <span
                                key={q.id}
                                className={`h-1.5 rounded-full transition-all ${
                                  isCurrent
                                    ? 'w-6 bg-[var(--pri)]'
                                    : answered
                                      ? 'w-3 bg-[var(--green)]'
                                      : 'w-3 bg-[var(--line-strong)]'
                                }`}
                              />
                            );
                          })}
                        </div>
                        <span className="font-code text-[11px] font-semibold text-[var(--muted)]">
                          {stepIdx + 1}/{DIAGNOSTIC_QUESTIONS.length}
                        </span>
                      </div>
                    </div>

                    {/* Crisp Code Snippet + Options Side-by-Side on Desktop */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                      <div className="lg:col-span-5 space-y-2">
                        <pre className="rounded-xl bg-[#0f172a] text-slate-100 border border-slate-800 p-4 text-xs font-code leading-relaxed overflow-x-auto m-0">
                          <code>{currentQuestion.code}</code>
                        </pre>
                      </div>

                      <div className="lg:col-span-7 space-y-3">
                        <h3 className="text-sm font-bold text-[var(--ink)] leading-snug">
                          {currentQuestion.prompt}
                        </h3>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {currentQuestion.options.map((opt, idx) => {
                            const isPicked = selectedOption === idx;
                            const isCorrect = idx === currentQuestion.correctIndex;
                            const revealed = selectedOption !== null;

                            let optionStyle =
                              'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--pri)]/55 text-[var(--ink)]';
                            if (revealed) {
                              if (isCorrect) {
                                optionStyle =
                                  'bg-[var(--green-soft)] border-[var(--green)]/60 text-[var(--green-dark)] font-semibold';
                              } else if (isPicked && !isCorrect) {
                                optionStyle =
                                  'bg-[var(--danger-soft)] border-[var(--danger)]/55 text-[var(--danger)]';
                              } else {
                                optionStyle =
                                  'bg-[var(--surface)] border-[var(--line-subtle)] text-[var(--muted)] opacity-65';
                              }
                            }

                            return (
                              <motion.button
                                key={opt}
                                type="button"
                                disabled={revealed}
                                whileHover={revealed ? undefined : { y: -1 }}
                                whileTap={revealed ? undefined : { scale: 0.985 }}
                                onClick={() => handleChooseOption(idx)}
                                className={`rounded-xl border px-3.5 py-2.5 text-left text-xs leading-snug flex items-center justify-between gap-2 transition-colors ${
                                  revealed ? 'cursor-default' : 'cursor-pointer'
                                } ${optionStyle}`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <span className="font-code text-[10.5px] font-semibold opacity-70 shrink-0">
                                    {String.fromCharCode(65 + idx)}.
                                  </span>
                                  <span>{opt}</span>
                                </span>
                                {revealed && isCorrect && (
                                  <CheckCircle2 className="w-4 h-4 text-[var(--green)] shrink-0" />
                                )}
                                {revealed && isPicked && !isCorrect && (
                                  <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                                )}
                              </motion.button>
                            );
                          })}
                        </div>

                        {/* Instant Feedback & Next Button */}
                        <AnimatePresence>
                          {selectedOption !== null && (
                            <motion.div
                              initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0 }}
                              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                              className="rounded-xl bg-[var(--surface)] border border-[var(--line)] px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <p className="text-xs text-[var(--dim)] leading-relaxed m-0">
                                <strong
                                  className={
                                    selectedOption === currentQuestion.correctIndex
                                      ? 'text-[var(--green-dark)] font-semibold'
                                      : 'text-[var(--ink)] font-semibold'
                                  }
                                >
                                  {selectedOption === currentQuestion.correctIndex ? 'Spot on: ' : 'Good to know: '}
                                </strong>
                                {currentQuestion.explanation}
                              </p>

                              <motion.button
                                type="button"
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.96 }}
                                onClick={handleAdvance}
                                className="btn-primary text-xs px-3.5 py-2 whitespace-nowrap shrink-0"
                              >
                                {stepIdx + 1 < DIAGNOSTIC_QUESTIONS.length
                                  ? 'Next question'
                                  : 'See my module'}
                                <ArrowRight className="w-3.5 h-3.5" />
                              </motion.button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="diagnostic-result"
                    initial={reduceMotion ? false : { opacity: 0, scale: 0.98, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-5"
                  >
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--green-dark)]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Score: {score}/{DIAGNOSTIC_QUESTIONS.length}
                        </span>
                        <span aria-hidden="true" className="text-[var(--muted)]">·</span>
                        <span className="font-semibold text-[var(--ink)]">
                          {activePlacement.levelLabel}
                        </span>
                        {primaryNeedsUnlock && (
                          <>
                            <span aria-hidden="true" className="text-[var(--muted)]">·</span>
                            <span className="text-[var(--pri-text)] font-medium">
                              Jumping unlocks this module immediately
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-[var(--ink)] tracking-tight">
                        {activePlacement.headline}
                      </h3>
                      <p className="text-xs text-[var(--dim)] leading-relaxed max-w-2xl m-0">
                        {activePlacement.summary}
                      </p>

                      {/* Per-question breakdown row */}
                      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-code tabular-nums">
                        {DIAGNOSTIC_QUESTIONS.map((q, idx) => {
                          const ok = (savedResult?.answers ?? answers)[idx] === q.correctIndex;
                          return (
                            <span
                              key={q.id}
                              className={`inline-flex items-center gap-1 ${
                                ok ? 'text-[var(--green-dark)] font-semibold' : 'text-[var(--muted)]'
                              }`}
                            >
                              {ok ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <XCircle className="w-3 h-3 opacity-60" />
                              )}
                              {q.tier}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
                      <motion.button
                        type="button"
                        whileHover={{ y: -1.5, scale: 1.02 }}
                        whileTap={{ scale: 0.96 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                        onClick={() => handleJumpToModule(activePlacement.primaryTab)}
                        className="btn-primary text-xs px-4 py-2.5 whitespace-nowrap"
                      >
                        {activePlacement.primaryTab === 'security' ? (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Compass className="w-3.5 h-3.5" />
                        )}
                        {activePlacement.primaryLabel}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </motion.button>

                      <div className="flex items-center gap-2">
                        {activePlacement.secondaryTab && activePlacement.secondaryLabel && (
                          <button
                            type="button"
                            onClick={() => handleJumpToModule(activePlacement.secondaryTab!)}
                            className="btn-flat text-xs px-3 py-1.5 whitespace-nowrap"
                          >
                            {activePlacement.secondaryLabel}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={startFreshQuiz}
                          className="btn-flat text-xs px-2.5 py-1.5 whitespace-nowrap text-[var(--muted)] hover:text-[var(--ink)]"
                          title="Retake 3-question skill check"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Retake
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}

/** Optional helper label for course name display if needed */
export function getCourseShortLabel(tab: TabId): string {
  if (tab === 'security') return 'Security Audit Lab';
  if (tab in COURSE_MAP) return COURSE_MAP[tab as CourseId].name;
  return 'Learning Paths';
}
