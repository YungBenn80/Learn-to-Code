import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, MessageSquare, Send, Trash2, X } from 'lucide-react';
import type { ActiveTutorContext } from './LessonPlayer';

interface ChatMsg {
  role: 'user' | 'model';
  text: string;
}

interface TutorDrawerProps {
  open: boolean;
  onClose: () => void;
  context: ActiveTutorContext & { sandboxLang?: string };
}

const QUICK_PROMPTS = [
  'Explain this step in plain English',
  'Give me a small hint without spoiling the answer',
  'Why did my code give that output or error?',
];

export function TutorDrawer({ open, onClose, context }: TutorDrawerProps) {
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || loading) return;

    const nextMessages: ChatMsg[] = [...messages, { role: 'user', text: clean }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await fetch('/api/tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages, context }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        setErrorMsg(data.error || `Tutor request failed (HTTP ${res.status}).`);
      } else {
        setMessages((prev) => [...prev, { role: 'model', text: data.text! }]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error contacting the AI tutor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-40 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.aside
            role="dialog"
            aria-label="AI Coding Tutor"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-[var(--surface)] border-l border-[var(--line)] h-full flex flex-col shadow-2xl"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-[var(--line)] flex items-center justify-between gap-2 bg-[var(--surface-2)]">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[var(--pri)] shrink-0" />
                  <h2 className="text-sm font-bold text-[var(--ink)]">Ask Tutor</h2>
                </div>
                {context.lessonTitle && (
                  <p className="text-xs text-[var(--muted)] truncate mt-0.5">
                    Viewing: {context.lessonTitle}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setErrorMsg('');
                    }}
                    title="Clear chat"
                    aria-label="Clear tutor conversation"
                    className="btn-flat p-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close tutor"
                  className="btn-flat p-2"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
              {messages.length === 0 && (
                <div className="space-y-4">
                  <div className="bg-[var(--surface-2)] border border-[var(--line)] rounded-xl p-4 text-sm text-[var(--dim)] leading-relaxed">
                    Ask anything about your current lesson, error message, or code. The tutor sees the step you are on and gives targeted hints before showing the full answer.
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[var(--muted)]">Quick prompts</p>
                    {QUICK_PROMPTS.map((q, qIdx) => (
                      <motion.button
                        key={q}
                        type="button"
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.06 + qIdx * 0.05, duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        whileHover={{ x: 3 }}
                        whileTap={{ scale: 0.985 }}
                        onClick={() => void sendQuestion(q)}
                        className="w-full text-left px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] hover:border-[var(--line-strong)] text-xs font-medium text-[var(--ink)] transition-colors cursor-pointer"
                      >
                        {q}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                  className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[var(--pri-btn)] text-white ml-8'
                      : 'bg-[var(--surface-2)] border border-[var(--line)] text-[var(--ink)] mr-4'
                  }`}
                >
                  <FormattedMessage text={m.text} isUser={m.role === 'user'} />
                </motion.div>
              ))}

              {loading && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="inline-flex items-center gap-2.5 text-xs font-medium text-[var(--muted)] px-3 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--line)]"
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--pri)]" />
                  <span>Thinking through your code</span>
                  <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                    {[0, 1, 2].map((dot) => (
                      <motion.span
                        key={dot}
                        animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
                        transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.16, ease: 'easeInOut' }}
                        className="w-1 h-1 rounded-full bg-[var(--pri)]"
                      />
                    ))}
                  </span>
                </motion.div>
              )}

              {errorMsg && (
                <div className="rounded-xl p-3.5 bg-[var(--danger-soft)] border border-[var(--danger)]/35 text-xs text-[var(--danger)] leading-relaxed">
                  <strong className="block font-semibold mb-0.5">Tutor unavailable</strong>
                  {errorMsg}
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(input);
              }}
              className="p-4 border-t border-[var(--line)] bg-[var(--surface-2)] flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a question about this step..."
                aria-label="Ask the AI tutor"
                className="flex-1 px-3.5 py-2.5 rounded-lg border border-[var(--line)] focus:border-[var(--sky)] focus:outline-none text-sm bg-[var(--surface)] text-[var(--ink)] placeholder:text-[var(--muted)]"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send question"
                className="btn-primary p-2.5"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

function FormattedMessage({ text, isUser }: { text: string; isUser: boolean }) {
  const segments = text.split(/```(?:[a-zA-Z]*)\n?([\s\S]*?)```/g);
  return (
    <div className="space-y-2">
      {segments.map((seg, idx) => {
        if (idx % 2 === 1) {
          return (
            <pre
              key={idx}
              className={`rounded-lg p-3 text-xs font-code overflow-x-auto m-0 ${
                isUser
                  ? 'bg-black/25 text-white'
                  : 'bg-[var(--console-bg)] text-[var(--console-ink)] border border-[var(--line)]'
              }`}
            >
              <code>{seg.trim()}</code>
            </pre>
          );
        }
        const trimmed = seg.trim();
        if (!trimmed) return null;
        return (
          <p key={idx} className="m-0 whitespace-pre-wrap">
            {trimmed}
          </p>
        );
      })}
    </div>
  );
}
