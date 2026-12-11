import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bug, CheckCircle2, Sparkles, Terminal, Trophy, X } from 'lucide-react';

export type EasterEggPopupKind =
  | 'terminal'
  | 'duck'
  | 'matrix'
  | 'bug-zap'
  | 'fireworks'
  | 'milestone'
  | 'quip'
  | 'binary';

export interface EasterEggEvent {
  id: number;
  kind: EasterEggPopupKind;
  title: string;
  body: string;
  code?: string;
  clicks: number;
  rank: string;
  discoveredCount: number;
  totalVarieties: number;
}

export interface EasterEggRank {
  minClicks: number;
  title: string;
}

export const EASTER_EGG_RANKS: EasterEggRank[] = [
  { minClicks: 50, title: 'Grandmaster of Easter Eggs' },
  { minClicks: 30, title: 'Stack Overflow Survivor' },
  { minClicks: 18, title: 'Rubber Duck Captain' },
  { minClicks: 10, title: 'Bug Whisperer' },
  { minClicks: 5, title: 'Curious Coder' },
];

export function getEasterEggRank(clicks: number): string {
  for (const r of EASTER_EGG_RANKS) {
    if (clicks >= r.minClicks) return r.title;
  }
  return '';
}

export const MORPH_GLYPHS = ['{ }', '=>', 'λ', 'fn', '01', '∞', '>_', 'py', '!=', '++', '⌘', '✓'];

interface VarietyTemplate {
  id: string;
  kind: EasterEggPopupKind;
  title: string;
  body: string;
  code?: string;
  logoAnim: number;
  morphGlyph?: string;
}

export const EASTER_EGG_VARIETIES: VarietyTemplate[] = [
  {
    id: 'term-hello',
    kind: 'terminal',
    title: 'fortune --dev',
    body: 'First, solve the problem. Then, write the code.',
    code: '$ python3 -c "print(\'Hello, curious human!\')"',
    logoAnim: 0,
  },
  {
    id: 'duck-explain',
    kind: 'duck',
    title: 'Rubber Duck Debugger',
    body: 'Explain the bug to me one line at a time. 90% of bugs confess halfway through the sentence.',
    logoAnim: 1,
    morphGlyph: '>_',
  },
  {
    id: 'matrix-cascade',
    kind: 'matrix',
    title: 'Entering the Matrix',
    body: 'You no longer see code — just clean loops, variables, and edge cases.',
    code: '01001000 01101001 00100001',
    logoAnim: 8,
    morphGlyph: '01',
  },
  {
    id: 'bug-squished',
    kind: 'bug-zap',
    title: 'Stray Bug Intercepted',
    body: 'An off-by-one bug tried to sneak into your loop. Caught and patched cleanly.',
    code: 'for i in range(len(items)): # safe!',
    logoAnim: 7,
    morphGlyph: '✓',
  },
  {
    id: 'syntax-burst',
    kind: 'fireworks',
    title: 'Syntax Fireworks',
    body: 'Curly braces, arrows, and semicolons celebrating your curiosity.',
    logoAnim: 3,
    morphGlyph: '{ }',
  },
  {
    id: 'term-coffee',
    kind: 'terminal',
    title: 'brew --status',
    body: 'HTTP 418: I’m a teapot — still ready to run your Python & JS though.',
    code: '$ curl -I https://learn.local/coffee -> 418',
    logoAnim: 2,
  },
  {
    id: 'duck-print',
    kind: 'duck',
    title: 'Rubber Duck Tip',
    body: 'When stuck, print the value right before the line that surprised you. Reality beats guessing every time.',
    logoAnim: 4,
    morphGlyph: 'fn',
  },
  {
    id: 'binary-secret',
    kind: 'binary',
    title: 'Binary Transmission',
    body: 'There are 10 kinds of people in the world: those who understand binary, and those who don’t.',
    code: '0b10 === 2  // true',
    logoAnim: 8,
    morphGlyph: '01',
  },
  {
    id: 'quip-git',
    kind: 'quip',
    title: 'Commit History Wisdom',
    body: 'Small commits with clear messages are love letters to your future self at 11 PM.',
    code: 'git commit -m "fix edge case in split_bill"',
    logoAnim: 5,
    morphGlyph: '=>',
  },
  {
    id: 'term-recursion',
    kind: 'terminal',
    title: 'Recursion Check',
    body: 'To understand recursion, you must first understand recursion (and remember a base case).',
    code: 'if n <= 1: return 1  # base case saves the stack',
    logoAnim: 6,
    morphGlyph: '∞',
  },
  {
    id: 'duck-ai',
    kind: 'duck',
    title: 'AI Supervisor Wisdom',
    body: 'AI writes drafts fast — you are the pilot who reads the diff and runs the tests.',
    logoAnim: 9,
    morphGlyph: 'λ',
  },
  {
    id: 'bug-null',
    kind: 'bug-zap',
    title: 'Zero-Index Guardian',
    body: 'Remember: arrays start at 0, so the 3rd item lives at index [2].',
    code: 'items[0] # first item, every time',
    logoAnim: 0,
    morphGlyph: '!=',
  },
  {
    id: 'quip-css',
    kind: 'quip',
    title: 'CSS Mastery Unlocked',
    body: 'Centering a div used to be an ancient riddle. Now it is just display: grid; place-items: center;',
    code: '.center { display: grid; place-items: center; }',
    logoAnim: 3,
    morphGlyph: '⌘',
  },
  {
    id: 'fireworks-ship',
    kind: 'fireworks',
    title: 'Ship It!',
    body: 'Every senior engineer started by printing "Hello, world!" and breaking something five minutes later.',
    logoAnim: 1,
    morphGlyph: '++',
  },
  {
    id: 'matrix-py',
    kind: 'matrix',
    title: 'Zen of Python',
    body: 'Simple is better than complex. Readability counts.',
    code: 'import this  # Tim Peters, 1999',
    logoAnim: 2,
    morphGlyph: 'py',
  },
];

interface EasterEggOverlayProps {
  event: EasterEggEvent | null;
  reduceMotion: boolean;
  onDismiss: () => void;
}

export function EasterEggOverlay({ event, reduceMotion, onDismiss }: EasterEggOverlayProps) {
  return (
    <AnimatePresence>
      {event && (
        <>
          {/* Optional brief Matrix code shower in top-right corner */}
          {!reduceMotion && event.kind === 'matrix' && <MatrixShower key={`mx-${event.id}`} />}

          {/* Optional radial syntax fireworks in bottom-right corner */}
          {!reduceMotion && (event.kind === 'fireworks' || event.kind === 'milestone') && (
            <SyntaxBurst key={`fw-${event.id}`} />
          )}

          {/* Main themed pop-up card */}
          <motion.div
            key={event.id}
            role="status"
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={`fixed bottom-5 right-5 z-50 w-[340px] max-w-[calc(100vw-2.5rem)] rounded-2xl border shadow-2xl overflow-hidden ${
              event.kind === 'terminal' || event.kind === 'matrix' || event.kind === 'binary'
                ? 'bg-[#0b111e] border-slate-700/90 text-slate-100'
                : event.kind === 'milestone'
                  ? 'bg-gradient-to-br from-[#0f172a] via-[#17233a] to-[#1e293b] border-[var(--pri)]/60 text-white'
                  : 'bg-[var(--surface)] border-[var(--line-strong)] text-[var(--ink)]'
            }`}
          >
            {/* Header bar */}
            <div
              className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 text-[11px] font-code ${
                event.kind === 'terminal' ||
                event.kind === 'matrix' ||
                event.kind === 'binary' ||
                event.kind === 'milestone'
                  ? 'border-white/10 bg-white/5 text-slate-300'
                  : 'border-[var(--line-subtle)] bg-[var(--surface-2)] text-[var(--muted)]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                {event.kind === 'terminal' && <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                {event.kind === 'matrix' && <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                {event.kind === 'binary' && <Terminal className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                {event.kind === 'bug-zap' && <Bug className="w-3.5 h-3.5 text-[var(--pri)] shrink-0" />}
                {event.kind === 'milestone' && <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                {event.kind === 'fireworks' && <Sparkles className="w-3.5 h-3.5 text-[var(--pri)] shrink-0" />}
                {event.kind === 'quip' && <Sparkles className="w-3.5 h-3.5 text-[var(--sky)] shrink-0" />}
                {event.kind === 'duck' && <RubberDuckIcon className="w-4 h-4 shrink-0" />}
                <span className="truncate">{event.title}</span>
              </span>

              <div className="flex items-center gap-2 shrink-0">
                <span className="tabular-nums opacity-75">
                  {event.discoveredCount}/{event.totalVarieties}
                </span>
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Dismiss surprise"
                  className="opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-3.5 space-y-2.5">
              {event.kind === 'bug-zap' && !reduceMotion && (
                <div className="flex items-center justify-between rounded-lg bg-[var(--green-soft)] border border-[var(--green)]/35 px-3 py-1.5 text-xs font-code text-[var(--green-dark)]">
                  <span className="inline-flex items-center gap-1.5">
                    <motion.span
                      initial={{ x: -16, rotate: -20 }}
                      animate={{ x: 0, rotate: 0 }}
                      transition={{ duration: 0.35 }}
                      className="inline-flex"
                    >
                      <Bug className="w-3.5 h-3.5 text-[var(--pri)]" />
                    </motion.span>
                    <span>bug_01</span>
                  </span>
                  <motion.span
                    initial={{ scale: 0.7, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: 0.2 }}
                    className="inline-flex items-center gap-1 font-semibold"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    patched
                  </motion.span>
                </div>
              )}

              <p
                className={`text-[13px] leading-relaxed m-0 ${
                  event.kind === 'terminal' ||
                  event.kind === 'matrix' ||
                  event.kind === 'binary' ||
                  event.kind === 'milestone'
                    ? 'text-slate-200'
                    : 'text-[var(--ink)]'
                }`}
              >
                {event.body}
              </p>

              {event.code && (
                <pre
                  className={`m-0 rounded-lg px-3 py-2 text-[11.5px] font-code overflow-x-auto ${
                    event.kind === 'matrix'
                      ? 'bg-emerald-950/60 border border-emerald-500/30 text-emerald-300'
                      : event.kind === 'terminal' || event.kind === 'binary' || event.kind === 'milestone'
                        ? 'bg-black/40 border border-white/10 text-sky-300'
                        : 'bg-[var(--code-bg)] border border-[var(--code-border)] text-[var(--ink)]'
                  }`}
                >
                  <code>{event.code}</code>
                </pre>
              )}

              <div
                className={`flex items-center justify-between text-[11px] pt-0.5 tabular-nums ${
                  event.kind === 'terminal' ||
                  event.kind === 'matrix' ||
                  event.kind === 'binary' ||
                  event.kind === 'milestone'
                    ? 'text-slate-400'
                    : 'text-[var(--muted)]'
                }`}
              >
                <span>Click #{event.clicks}</span>
                <span className="font-medium">
                  {event.rank ? `Rank: ${event.rank}` : `${Math.max(0, 5 - event.clicks)} more to unlock rank`}
                </span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function RubberDuckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M15.5 7.5a3.5 3.5 0 1 0-5.4 2.9C7.8 11 6 12.6 5 14.5c-.6 1.2-.2 3 1.2 4 1.5 1 4.2 1.5 7 1.5 3.4 0 6.3-1.4 6.8-4.2.3-1.8-.8-3.4-2.2-4.1.9-.6 1.5-1.4 2.7-1.7-1.1-.6-2.2-.8-3.3-.6.1-.6.3-1.2.3-1.9Z"
        fill="#facc15"
        stroke="#ca8a04"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="13.2" cy="7.2" r="0.9" fill="#0f172a" />
      <path d="M16.8 8.2l2.6.5-2.3 1.2" fill="#f97316" stroke="#c2410c" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

function MatrixShower() {
  const columns = ['01101001', 'def fn()', '10110010', 'return 1', '01010111', '=> true'];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed top-16 right-6 z-40 flex gap-3 overflow-hidden h-36 opacity-80"
    >
      {columns.map((col, i) => (
        <motion.div
          key={i}
          initial={{ y: -90, opacity: 0 }}
          animate={{ y: 120, opacity: [0, 0.9, 0] }}
          transition={{ duration: 1.5 + (i % 3) * 0.25, delay: i * 0.08, ease: 'linear' }}
          className="font-code text-[11px] font-semibold text-emerald-500 dark:text-emerald-400 [writing-mode:vertical-rl]"
        >
          {col}
        </motion.div>
      ))}
    </div>
  );
}

function SyntaxBurst() {
  const tokens = ['{ }', '=>', '</>', '[]', '()', '++', ';', 'λ', '01', 'fn'];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed bottom-24 right-44 z-50"
    >
      {tokens.map((tok, i) => {
        const angle = (i / tokens.length) * Math.PI * 2;
        const dist = 54 + (i % 3) * 24;
        const tx = Math.cos(angle) * dist;
        const ty = Math.sin(angle) * dist - 14;
        return (
          <motion.span
            key={i}
            initial={{ x: 0, y: 0, scale: 0.4, opacity: 1 }}
            animate={{ x: tx, y: ty, scale: 1, opacity: 0 }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: (i % 4) * 0.03 }}
            className="absolute font-code text-xs font-bold text-[var(--pri)]"
          >
            {tok}
          </motion.span>
        );
      })}
    </div>
  );
}
