import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Play, RotateCcw, Terminal } from 'lucide-react';
import { DEFAULT_SANDBOX } from '../data/curriculumMeta';
import { useProgress } from '../context/ProgressContext';
import { isPythonWarm, runCode } from '../lib/codeRunner';
import type { CodeLang } from '../types/course';
import type { ActiveTutorContext } from './LessonPlayer';

interface SandboxViewProps {
  onContextChange: (ctx: ActiveTutorContext & { sandboxLang?: string }) => void;
}

export function SandboxView({ onContextChange }: SandboxViewProps) {
  const { progress, setSandboxCode } = useProgress();
  const [lang, setLang] = useState<CodeLang>('py');
  const [running, setRunning] = useState(false);
  const [loadingPy, setLoadingPy] = useState(false);
  const [out, setOut] = useState('');
  const [err, setErr] = useState('');
  const [runNonce, setRunNonce] = useState(0);

  const code =
    lang === 'py' ? progress.sandboxPy : lang === 'js' ? progress.sandboxJs : progress.sandboxHtml;

  useEffect(() => {
    onContextChange({
      lessonTitle: 'Free Sandbox',
      courseName: 'Sandbox',
      stepType: 'sandbox',
      sandboxLang: lang === 'py' ? 'Python' : lang === 'js' ? 'JavaScript' : 'HTML & CSS',
      userCode: code,
      lastOutput: out,
      lastError: err,
    });
  }, [code, err, lang, onContextChange, out]);

  const handleRun = async () => {
    if (lang === 'html') return;
    setRunning(true);
    setOut('');
    setErr('');
    if (lang === 'py' && !isPythonWarm()) setLoadingPy(true);
    const res = await runCode(lang, code);
    setLoadingPy(false);
    setRunning(false);
    setOut(res.stdout);
    setErr(res.err);
    setRunNonce((n) => n + 1);
  };

  const handleReset = () => {
    setSandboxCode(lang, DEFAULT_SANDBOX[lang]);
    setOut('');
    setErr('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      setSandboxCode(lang, code.slice(0, start) + '  ' + code.slice(end));
      requestAnimationFrame(() => {
        target.selectionStart = target.selectionEnd = start + 2;
      });
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-5 lg:px-8 py-7 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink)] tracking-tight">Code Sandbox</h1>
          <p className="text-sm text-[var(--dim)] mt-0.5">
            Experiment safely in your browser. Drafts save automatically and sync when signed in.
          </p>
        </div>

        {/* Sleek Segmented Language Switcher */}
        <div className="inline-flex items-center gap-1 p-1 bg-[var(--surface-subtle)] rounded-xl border border-[var(--line)]">
          {(
            [
              ['py', 'Python 3'],
              ['js', 'JavaScript'],
              ['html', 'HTML & CSS'],
            ] as [CodeLang, string][]
          ).map(([id, label]) => {
            const active = lang === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setLang(id);
                  setOut('');
                  setErr('');
                }}
                className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--dim)] hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="sandboxLangPill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-lg bg-[var(--surface)] border border-[var(--line)] shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="surface-card rounded-2xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={lang}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.14 }}
                className="text-xs font-code font-semibold text-[var(--muted)]"
              >
                {lang === 'py' ? 'main.py' : lang === 'js' ? 'main.js' : 'index.html'}
              </motion.span>
            </AnimatePresence>
            <div className="flex items-center gap-2">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={handleReset}
                className="btn-flat text-xs py-1.5 px-3"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </motion.button>
              {lang !== 'html' && (
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => void handleRun()}
                  disabled={running}
                  className="btn-primary text-xs py-1.5 px-3.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {loadingPy ? 'Loading Python...' : running ? 'Running...' : 'Run'}
                </motion.button>
              )}
            </div>
          </div>

          <textarea
            aria-label="Sandbox code editor"
            value={code}
            onChange={(e) => setSandboxCode(lang, e.target.value)}
            onKeyDown={handleKeyDown}
            rows={15}
            spellCheck={false}
            className="code-editor w-full bg-[var(--code-bg)] border border-[var(--code-border)] rounded-xl p-4 text-[13px] text-[var(--ink)] leading-relaxed resize-y focus:border-[var(--sky)] focus:outline-none transition-colors"
          />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06, duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          className="surface-card rounded-2xl p-5 flex flex-col gap-3"
        >
          <div className="text-xs font-semibold text-[var(--muted)] flex items-center gap-1.5">
            <Terminal className="w-3.5 h-3.5" />
            {lang === 'html' ? 'Live HTML preview (sandboxed, no scripts)' : 'Console output'}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {lang === 'html' ? (
              <motion.iframe
                key="html-preview"
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.99 }}
                transition={{ duration: 0.18 }}
                title="Sandbox HTML preview"
                sandbox=""
                srcDoc={code}
                className="w-full flex-1 min-h-[320px] border border-[var(--line)] rounded-xl bg-white"
              />
            ) : (
              <motion.div
                key="console-preview"
                initial={{ opacity: 0, scale: 0.99 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.99 }}
                transition={{ duration: 0.18 }}
                className="flex-1 min-h-[320px] bg-[var(--console-bg)] text-[var(--console-ink)] border border-[var(--line)] rounded-xl p-4 text-xs font-code space-y-2 overflow-auto"
              >
                {loadingPy && (
                  <p className="text-sky-300 m-0">
                    Loading in-browser Python 3 (WebAssembly) for the first time...
                  </p>
                )}
                {!loadingPy && !out && !err && (
                  <p className="text-slate-400 m-0">
                    Click Run to execute your {lang === 'py' ? 'Python' : 'JavaScript'} code safely in a browser worker.
                  </p>
                )}
                {(out || err) && (
                  <motion.div
                    key={runNonce}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-1.5"
                  >
                    {out && <pre className="m-0 whitespace-pre-wrap">{out}</pre>}
                    {err && <pre className="m-0 whitespace-pre-wrap text-red-400">{err}</pre>}
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}
