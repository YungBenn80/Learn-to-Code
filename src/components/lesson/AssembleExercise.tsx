import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, CheckCircle2, Delete, RotateCcw } from 'lucide-react';
import type { AssembleStep } from '../../types/course';

interface AssembleExerciseProps {
  step: AssembleStep;
  selectedIndices: number[];
  status: 'idle' | 'ok' | 'err';
  feedbackMsg: string;
  shakeKey: number;
  onAddToken: (bankIdx: number) => void;
  onRemoveAt: (slotIdx: number) => void;
  onUndo: () => void;
  onClear: () => void;
  onCheck: () => void;
}

const LANG_LABEL: Record<string, string> = {
  py: 'build.py',
  js: 'build.js',
  html: 'build.html',
  none: 'command',
};

export function AssembleExercise({
  step,
  selectedIndices,
  status,
  feedbackMsg,
  shakeKey,
  onAddToken,
  onRemoveAt,
  onUndo,
  onClear,
  onCheck,
}: AssembleExerciseProps) {
  const usedSet = new Set(selectedIndices);
  const placedTokens = selectedIndices.map((idx) => step.tokens[idx]).filter((t) => t !== undefined);
  const joinSep = step.joinWith ?? ' ';
  const previewLine = placedTokens.join(joinSep);
  const isSolved = status === 'ok';

  return (
    <>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
          <span className="font-semibold text-[var(--pri-text)]">Build the code · Tap blocks in order</span>
          <span className="font-code text-[11px] tabular-nums">
            {placedTokens.length} / {step.solution.length} blocks
          </span>
        </div>
        <h1 className="text-xl font-bold text-[var(--ink)] tracking-tight leading-snug">{step.q}</h1>
      </div>

      {/* Interactive Code Assembly Slot */}
      <div
        key={`asm-box-${status === 'err' ? shakeKey : 0}`}
        className={`rounded-xl border overflow-hidden transition-colors ${
          status === 'ok'
            ? 'animate-success-glow border-[var(--green)] bg-[var(--code-bg)]'
            : status === 'err'
              ? 'animate-shake border-[var(--danger)] bg-[var(--code-bg)]'
              : 'border-[var(--code-border)] bg-[var(--code-bg)]'
        }`}
      >
        <div className="px-3.5 py-2 bg-[var(--surface-2)] border-b border-[var(--line-subtle)] flex items-center justify-between gap-2 text-[11px] font-code text-[var(--muted)]">
          <span>{LANG_LABEL[step.lang || 'py'] || 'build.py'}</span>
          <div className="flex items-center gap-3">
            {!isSolved && selectedIndices.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={onUndo}
                  className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-[var(--dim)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                >
                  <Delete className="w-3 h-3" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={onClear}
                  className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-[var(--dim)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  Clear
                </button>
              </>
            )}
            {isSolved && (
              <span className="inline-flex items-center gap-1 font-sans font-semibold text-[var(--green-dark)]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Verified
              </span>
            )}
          </div>
        </div>

        <div className="p-4 space-y-3">
          {step.context && (
            <pre className="m-0 text-[13px] font-code text-[var(--muted)] leading-relaxed whitespace-pre-wrap">
              <code>{step.context}</code>
            </pre>
          )}

          {/* Placed code token tray */}
          <div
            aria-label="Assembled code tray"
            className="min-h-[52px] rounded-lg border border-dashed border-[var(--line-strong)] bg-[var(--surface)]/75 px-3 py-2.5 flex flex-wrap items-center gap-2"
          >
            <AnimatePresence initial={false}>
              {selectedIndices.length === 0 ? (
                <motion.span
                  key="placeholder"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-xs font-code text-[var(--muted)] select-none"
                >
                  Tap code blocks below to build your line here...
                </motion.span>
              ) : (
                selectedIndices.map((bankIdx, slotIdx) => {
                  const tok = step.tokens[bankIdx];
                  return (
                    <motion.button
                      key={`${bankIdx}-${slotIdx}`}
                      type="button"
                      layout
                      disabled={isSolved}
                      initial={{ opacity: 0, scale: 0.86, y: 6 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.86 }}
                      transition={{ type: 'spring', stiffness: 480, damping: 28 }}
                      whileHover={!isSolved ? { y: -1 } : undefined}
                      whileTap={!isSolved ? { scale: 0.94 } : undefined}
                      onClick={() => !isSolved && onRemoveAt(slotIdx)}
                      title={isSolved ? tok : 'Tap to remove block'}
                      className={`px-2.5 py-1.5 rounded-lg border font-code text-[13px] font-semibold transition-colors ${
                        isSolved
                          ? 'bg-[var(--green-soft)] border-[var(--green)] text-[var(--green-dark)] cursor-default'
                          : 'bg-[var(--pri-soft)] border-[var(--pri)]/55 text-[var(--pri-text)] hover:bg-[var(--danger-soft)] hover:border-[var(--danger)]/50 hover:text-[var(--danger)] cursor-pointer'
                      }`}
                    >
                      {tok}
                    </motion.button>
                  );
                })
              )}
            </AnimatePresence>
          </div>

          {/* Crisp assembled line preview */}
          {previewLine && (
            <div className="flex items-center gap-2 text-xs text-[var(--muted)] font-code pt-0.5 overflow-x-auto">
              <span className="select-none text-[11px] font-sans text-[var(--muted)] shrink-0">Preview:</span>
              <code className="text-[var(--ink)] font-medium whitespace-pre">{previewLine}</code>
            </div>
          )}
        </div>
      </div>

      {/* Tactile Code Key Bank */}
      <div className="space-y-2.5">
        <div className="text-xs font-medium text-[var(--muted)]">
          Tap blocks in order (tap a placed block above to remove it):
        </div>
        <div className="flex flex-wrap gap-2">
          {step.tokens.map((tok, bankIdx) => {
            const isUsed = usedSet.has(bankIdx);
            return (
              <motion.button
                key={`${bankIdx}-${tok}`}
                type="button"
                disabled={isUsed || isSolved}
                whileHover={!isUsed && !isSolved ? { y: -2 } : undefined}
                whileTap={!isUsed && !isSolved ? { scale: 0.94 } : undefined}
                transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                onClick={() => onAddToken(bankIdx)}
                className={`px-3 py-2 rounded-lg border font-code text-[13px] font-semibold transition-all ${
                  isUsed
                    ? 'bg-[var(--surface-subtle)] border-[var(--line-subtle)] text-[var(--muted)]/40 cursor-default shadow-none'
                    : isSolved
                      ? 'bg-[var(--surface-2)] border-[var(--line)] text-[var(--muted)] cursor-default'
                      : 'bg-[var(--surface)] border-[var(--line-strong)] text-[var(--ink)] hover:border-[var(--pri)] hover:text-[var(--pri-text)] hover:bg-[var(--surface-hover)] cursor-pointer shadow-[0_2px_0_0_var(--line)] active:shadow-none active:translate-y-[1px]'
                }`}
              >
                {tok}
              </motion.button>
            );
          })}
        </div>
      </div>

      {!isSolved && (
        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            disabled={selectedIndices.length === 0}
            onClick={onCheck}
            className="btn-primary text-sm"
          >
            <Check className="w-4 h-4" />
            Check code
          </button>
          {selectedIndices.length > 0 && selectedIndices.length < step.solution.length && (
            <span className="text-xs text-[var(--muted)] tabular-nums">
              Add {step.solution.length - selectedIndices.length} more{' '}
              {step.solution.length - selectedIndices.length === 1 ? 'block' : 'blocks'}
            </span>
          )}
        </div>
      )}

      <AnimatePresence mode="wait">
        {status !== 'idle' && feedbackMsg && (
          <motion.div
            key={`asm-fb-${status}-${shakeKey}`}
            initial={{ opacity: 0, y: 6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className={`rounded-xl p-4 text-sm leading-relaxed border ${
              status === 'ok'
                ? 'bg-[var(--green-soft)] text-[var(--green-dark)] border-[var(--green)]/40'
                : 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/35'
            }`}
          >
            <strong className="block font-semibold mb-0.5">
              {status === 'ok' ? 'Clean code!' : 'Almost there — adjust the order'}
            </strong>
            {feedbackMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
