import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Code2, XCircle } from 'lucide-react';
import type { QuizStep } from '../../types/course';

interface QuizExerciseProps {
  step: QuizStep;
  quizOrder: number[];
  selectedQuiz: number | null;
  shakeKey: number;
  onPick: (origIdx: number) => void;
}

const LANG_LABEL: Record<string, string> = {
  py: 'snippet.py',
  js: 'snippet.js',
  html: 'snippet.html',
  none: 'snippet.txt',
};

export function QuizExercise({
  step,
  quizOrder,
  selectedQuiz,
  shakeKey,
  onPick,
}: QuizExerciseProps) {
  // Keyboard shortcuts: 1-4 or A-D to select an option
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      let displayIdx = -1;
      if (key >= '1' && key <= '9') {
        displayIdx = Number(key) - 1;
      } else if (key >= 'a' && key <= 'f') {
        displayIdx = key.charCodeAt(0) - 97;
      }
      if (displayIdx >= 0 && displayIdx < quizOrder.length) {
        e.preventDefault();
        onPick(quizOrder[displayIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onPick, quizOrder]);

  return (
    <>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
          <span className="font-semibold text-[var(--pri-text)]">
            {step.code ? 'Predict & check · Multiple choice' : 'Quick check · Multiple choice'}
          </span>
          <span className="hidden sm:inline font-code text-[11px]">Keys A–{String.fromCharCode(64 + quizOrder.length)}</span>
        </div>
        <h1 className="text-xl font-bold text-[var(--ink)] tracking-tight leading-snug">{step.q}</h1>
      </div>

      {step.code && (
        <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
          <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] flex items-center gap-2 text-[11px] font-code text-[var(--muted)]">
            <Code2 className="w-3.5 h-3.5 text-[var(--pri)]" />
            <span>{LANG_LABEL[step.lang || 'py'] || 'snippet.py'}</span>
          </div>
          <pre className="p-4 text-[13px] overflow-x-auto text-[var(--ink)] leading-relaxed m-0">
            <code>{step.code}</code>
          </pre>
        </div>
      )}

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
                delay: displayIdx * 0.04,
                duration: 0.22,
                ease: [0.16, 1, 0.3, 1],
              }}
              whileHover={{ x: 3 }}
              whileTap={{ scale: 0.99 }}
              onClick={() => onPick(origIdx)}
              className={`w-full text-left px-4 py-3.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                showCorrect
                  ? 'animate-success-glow bg-[var(--green-soft)] border-[var(--green)] text-[var(--green-dark)]'
                  : showWrong
                    ? 'animate-shake bg-[var(--danger-soft)] border-[var(--danger)] text-[var(--danger)]'
                    : 'bg-[var(--surface)] border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-hover)] text-[var(--ink)]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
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
                <span className="leading-snug">{optText}</span>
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
              {selectedQuiz === step.correct ? 'Spot on!' : 'Not quite — try another option'}
            </strong>
            {selectedQuiz === step.correct
              ? step.why
              : 'Look closely at how each line executes and pick another choice.'}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
