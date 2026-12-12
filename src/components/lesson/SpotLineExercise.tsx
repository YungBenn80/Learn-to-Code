import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, MousePointerClick, XCircle } from 'lucide-react';
import type { SpotStep } from '../../types/course';

interface SpotLineExerciseProps {
  step: SpotStep;
  selectedLine: number | null;
  shakeKey: number;
  onPickLine: (lineIdx: number) => void;
}

const LANG_LABEL: Record<string, string> = {
  py: 'inspect.py',
  js: 'inspect.js',
  html: 'inspect.html',
  none: 'inspect.txt',
};

export function SpotLineExercise({
  step,
  selectedLine,
  shakeKey,
  onPickLine,
}: SpotLineExerciseProps) {
  const lines = step.code.split('\n');
  const isSolved = selectedLine === step.correctLine;

  return (
    <>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
          <span className="font-semibold text-[var(--pri-text)]">Interactive code check · Tap a line</span>
          <span className="inline-flex items-center gap-1 text-[11px]">
            <MousePointerClick className="w-3.5 h-3.5" />
            Click the matching line
          </span>
        </div>
        <h1 className="text-xl font-bold text-[var(--ink)] tracking-tight leading-snug">{step.q}</h1>
      </div>

      <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden">
        <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] flex items-center justify-between text-[11px] font-code text-[var(--muted)]">
          <span>{LANG_LABEL[step.lang || 'py'] || 'inspect.py'}</span>
          <span>{isSolved ? `Line ${step.correctLine + 1} verified` : `${lines.length} lines · Tap to inspect`}</span>
        </div>

        <div className="divide-y divide-[var(--line-subtle)]/60 py-1">
          {lines.map((lineText, idx) => {
            const isBlank = !lineText.trim();
            const picked = selectedLine === idx;
            const isCorrect = idx === step.correctLine;
            const showCorrect = picked && isCorrect;
            const showWrong = picked && !isCorrect;

            if (isBlank) {
              return (
                <div
                  key={idx}
                  className="px-3.5 py-1.5 flex items-center gap-3 text-[13px] font-code text-[var(--muted)]/50 select-none"
                >
                  <span className="w-5 text-right text-[11px] tabular-nums">{idx + 1}</span>
                  <span>&nbsp;</span>
                </div>
              );
            }

            return (
              <motion.button
                key={`${idx}-${showWrong ? shakeKey : 0}`}
                type="button"
                whileHover={!isSolved ? { x: 2 } : undefined}
                whileTap={!isSolved ? { scale: 0.995 } : undefined}
                onClick={() => onPickLine(idx)}
                className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 font-code text-[13px] transition-colors cursor-pointer ${
                  showCorrect
                    ? 'animate-success-glow bg-[var(--green-soft)] text-[var(--green-dark)] font-semibold'
                    : showWrong
                      ? 'animate-shake bg-[var(--danger-soft)] text-[var(--danger)]'
                      : 'text-[var(--ink)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-5 text-right text-[11px] tabular-nums shrink-0 ${
                      showCorrect
                        ? 'text-[var(--green-dark)] font-bold'
                        : showWrong
                          ? 'text-[var(--danger)] font-bold'
                          : 'text-[var(--muted)]'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <code className="whitespace-pre overflow-x-auto">{lineText}</code>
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
      </div>

      <AnimatePresence mode="wait">
        {selectedLine !== null && (
          <motion.div
            key={`spot-fb-${selectedLine}`}
            initial={{ opacity: 0, y: 8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className={`rounded-xl p-4 text-sm leading-relaxed border ${
              isSolved
                ? 'bg-[var(--green-soft)] text-[var(--green-dark)] border-[var(--green)]/40'
                : 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/35'
            }`}
          >
            <strong className="block font-semibold mb-0.5">
              {isSolved ? `Correct — line ${step.correctLine + 1}` : `Not line ${selectedLine + 1} — try another line`}
            </strong>
            {isSolved
              ? step.why
              : 'Read each line from top to bottom and tap the one that matches the prompt.'}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
