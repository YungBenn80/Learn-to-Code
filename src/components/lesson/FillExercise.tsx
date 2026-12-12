import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Keyboard, Sparkles } from 'lucide-react';
import type { FillStep } from '../../types/course';

interface FillExerciseProps {
  step: FillStep;
  value: string;
  feedback: { ok: boolean; msg: string } | null;
  shakeKey: number;
  onChangeValue: (val: string) => void;
  onCheck: (overrideVal?: string) => void;
}

export function FillExercise({
  step,
  value,
  feedback,
  shakeKey,
  onChangeValue,
  onCheck,
}: FillExerciseProps) {
  const hasChoices = Array.isArray(step.choices) && step.choices.length >= 2;
  const [showKeyboard, setShowKeyboard] = useState(!hasChoices);
  const isSolved = Boolean(feedback?.ok);
  const parts = step.code.split('___');
  const displayVal = value.trim() ? value : '___';
  const status: 'idle' | 'ok' | 'err' = feedback ? (feedback.ok ? 'ok' : 'err') : 'idle';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCheck();
  };

  return (
    <>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
          <span className="font-semibold text-[var(--pri-text)]">
            {hasChoices ? 'Fill in the blank · Tap or type' : 'Fill in the blank'}
          </span>
          {hasChoices && !isSolved && (
            <button
              type="button"
              onClick={() => setShowKeyboard((v) => !v)}
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--dim)] hover:text-[var(--ink)] cursor-pointer transition-colors"
            >
              <Keyboard className="w-3.5 h-3.5" />
              {showKeyboard ? 'Use tap blocks' : 'Type manually'}
            </button>
          )}
        </div>
        <h1 className="text-xl font-bold text-[var(--ink)] tracking-tight leading-snug">{step.q}</h1>
      </div>

      {/* Live Code Slot Card */}
      <div
        key={`fill-code-${status === 'err' ? shakeKey : 0}`}
        className={`rounded-xl border bg-[var(--code-bg)] overflow-hidden transition-colors ${
          status === 'ok'
            ? 'border-[var(--green)]'
            : status === 'err'
              ? 'animate-shake border-[var(--danger)]'
              : 'border-[var(--code-border)]'
        }`}
      >
        <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] flex items-center justify-between text-[11px] font-code text-[var(--muted)]">
          <span>Live code slot</span>
          <span>{value.trim() ? 'Previewing your answer' : 'Select or type the missing piece'}</span>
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

      {/* Mimo Tap-to-Fill Code Key Bank */}
      {hasChoices && !showKeyboard && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2.5">
            {step.choices!.map((choice, idx) => {
              const selected = value.trim() === choice;
              return (
                <motion.button
                  key={`${idx}-${choice}`}
                  type="button"
                  disabled={isSolved}
                  whileHover={!isSolved ? { y: -2 } : undefined}
                  whileTap={!isSolved ? { scale: 0.95 } : undefined}
                  transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                  onClick={() => onChangeValue(choice)}
                  className={`px-3.5 py-2.5 rounded-lg border font-code text-[13px] font-semibold transition-all ${
                    isSolved && selected
                      ? 'bg-[var(--green-soft)] border-[var(--green)] text-[var(--green-dark)] cursor-default'
                      : selected
                        ? 'bg-[var(--pri-soft)] border-[var(--pri)] text-[var(--pri-text)] cursor-pointer shadow-xs'
                        : isSolved
                          ? 'bg-[var(--surface-2)] border-[var(--line-subtle)] text-[var(--muted)] cursor-default'
                          : 'bg-[var(--surface)] border-[var(--line-strong)] text-[var(--ink)] hover:border-[var(--pri)] hover:text-[var(--pri-text)] hover:bg-[var(--surface-hover)] cursor-pointer shadow-[0_2px_0_0_var(--line)] active:shadow-none active:translate-y-[1px]'
                  }`}
                >
                  {choice}
                </motion.button>
              );
            })}
          </div>

          {!isSolved && (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!value.trim()}
                onClick={() => onCheck()}
                className="btn-primary text-sm"
              >
                <Check className="w-4 h-4" />
                Check answer
              </button>
              {!value.trim() && (
                <span className="text-xs text-[var(--muted)] inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--pri)]" />
                  Tap a code block above to fill the slot
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Keyboard Typing Input Mode */}
      {(!hasChoices || showKeyboard) && (
        <form
          onSubmit={handleSubmit}
          className={`flex flex-col sm:flex-row gap-3 ${feedback && !feedback.ok ? 'animate-shake' : ''}`}
          key={`fill-form-${feedback && !feedback.ok ? shakeKey : 0}`}
        >
          <input
            type="text"
            value={value}
            disabled={isSolved}
            onChange={(e) => onChangeValue(e.target.value)}
            placeholder="Type the missing piece (or the full completed line)"
            aria-label="Fill in the blank answer"
            className="flex-1 px-3.5 py-2.5 rounded-lg border border-[var(--line)] focus:border-[var(--sky)] focus:outline-none font-code text-sm bg-[var(--surface)] text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
          {!isSolved && (
            <button type="submit" disabled={!value.trim()} className="btn-primary text-sm">
              Check answer
            </button>
          )}
        </form>
      )}

      <AnimatePresence mode="wait">
        {feedback && (
          <motion.div
            key={`fill-fb-${feedback.ok}-${shakeKey}`}
            initial={{ opacity: 0, y: 6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className={`rounded-xl p-4 text-sm border leading-relaxed ${
              feedback.ok
                ? 'bg-[var(--green-soft)] text-[var(--green-dark)] border-[var(--green)]/40'
                : 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/35'
            }`}
          >
            <strong className="block font-semibold mb-0.5">
              {feedback.ok ? 'Correct!' : 'Try again'}
            </strong>
            {feedback.msg}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
