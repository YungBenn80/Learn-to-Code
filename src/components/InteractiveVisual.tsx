import React, { useEffect, useId, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  Database,
  GitBranch,
  Globe,
  KeyRound,
  Layers,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { VisualSpec } from '../types/course';

interface InteractiveVisualProps {
  vis: VisualSpec;
}

export function InteractiveVisual({ vis }: InteractiveVisualProps) {
  switch (vis.kind) {
    case 'flow':
      return <FlowVisual nodes={vis.nodes} accentIndex={vis.accentIndex} />;
    case 'cells':
      return <CellsVisual items={vis.items} startIndex={vis.startIndex} highlight={vis.highlight} />;
    case 'kv':
      return <KvVisual pairs={vis.pairs} />;
    case 'table':
      return <TableVisual headers={vis.headers} rows={vis.rows} />;
    case 'stack':
      return <StackVisual layers={vis.layers} />;
    case 'cycle':
      return <CycleVisual steps={vis.steps} />;
    case 'boxmodel':
      return <BoxModelVisual />;
    case 'branch':
      return <BranchVisual mainCommits={vis.mainCommits} featCommits={vis.featCommits} />;
    case 'trace':
      return <TraceVisual lines={vis.lines} />;
  }
}

function inferNodeIcon(label: string) {
  const s = label.toLowerCase();
  if (s.includes('sql') || s.includes('db') || s.includes('table') || s.includes('storage')) return Database;
  if (s.includes('http') || s.includes('browser') || s.includes('client') || s.includes('web') || s.includes('url')) return Globe;
  if (s.includes('git') || s.includes('branch') || s.includes('commit')) return GitBranch;
  if (s.includes('hash') || s.includes('safe') || s.includes('secret') || s.includes('redact') || s.includes('validate')) return ShieldCheck;
  if (s.includes('output') || s.includes('print') || s.includes('console') || s.includes('terminal')) return Terminal;
  if (s.includes('ai') || s.includes('model') || s.includes('prompt')) return Cpu;
  if (s.includes('key') || s.includes('dict') || s.includes('json')) return KeyRound;
  if (s.includes('layer') || s.includes('component') || s.includes('state') || s.includes('react')) return Layers;
  return Code2;
}

function inferValueType(raw: string): { label: string; colorClass: string } {
  const s = raw.trim();
  if (/^["'].*["']$/.test(s) || s.toLowerCase().includes('str')) {
    return { label: 'string', colorClass: 'text-emerald-600 dark:text-emerald-400' };
  }
  if (/^-?\d+(\.\d+)?$/.test(s) || s.toLowerCase().includes('int') || s.toLowerCase().includes('num')) {
    return { label: 'number', colorClass: 'text-sky-600 dark:text-sky-400' };
  }
  if (/^(true|false|none|null|undefined)$/i.test(s)) {
    return { label: 'boolean', colorClass: 'text-amber-600 dark:text-amber-400' };
  }
  return { label: 'value', colorClass: 'text-[var(--pri-text)]' };
}

/* -------------------------------------------------------------------------- */
/* 1. FLOW — Interactive Signal & Pipeline Visualizer                         */
/* -------------------------------------------------------------------------- */
function FlowVisual({ nodes, accentIndex }: { nodes: string[]; accentIndex: number }) {
  const initialIdx = Math.max(0, Math.min(nodes.length - 1, accentIndex));
  const [active, setActive] = useState(initialIdx);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setActive(Math.max(0, Math.min(nodes.length - 1, accentIndex)));
    setPlaying(false);
  }, [accentIndex, nodes]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setActive((prev) => (prev + 1) % nodes.length);
    }, 1350);
    return () => window.clearInterval(id);
  }, [playing, nodes.length]);

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--line-subtle)] flex items-center justify-between gap-2 bg-[var(--surface)]/70">
        <span className="text-[11px] font-semibold text-[var(--muted)]">
          Interactive flow · Click any stage or play
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setActive((a) => (a - 1 + nodes.length) % nodes.length);
            }}
            aria-label="Previous stage"
            className="p-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--ink)] cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[11px] font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] cursor-pointer transition-colors"
          >
            {playing ? <Pause className="w-3 h-3 text-[var(--pri)]" /> : <Play className="w-3 h-3 text-[var(--pri)] fill-current" />}
            {playing ? 'Pause' : 'Play flow'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setActive((a) => (a + 1) % nodes.length);
            }}
            aria-label="Next stage"
            className="p-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--ink)] cursor-pointer transition-colors"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-4 lg:p-5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
          {nodes.map((label, i) => {
            const Icon = inferNodeIcon(label);
            const isCurrent = i === active;
            const isPassed = i < active;

            return (
              <React.Fragment key={`${label}-${i}`}>
                <motion.button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setActive(i);
                  }}
                  animate={{
                    scale: isCurrent ? 1.02 : 1,
                    y: isCurrent ? -2 : 0,
                  }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className={`relative flex-1 min-w-0 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[var(--surface)] border-[var(--pri)] shadow-[0_6px_20px_-10px_rgba(229,77,46,0.45)]'
                      : isPassed
                        ? 'bg-[var(--surface)] border-[var(--green)]/45'
                        : 'bg-[var(--surface)]/75 border-[var(--line)] hover:border-[var(--line-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-1.5">
                    <span
                      className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                        isCurrent
                          ? 'bg-[var(--pri-soft)] text-[var(--pri)]'
                          : isPassed
                            ? 'bg-[var(--green-soft)] text-[var(--green-dark)]'
                            : 'bg-[var(--surface-subtle)] text-[var(--muted)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[10px] font-code font-semibold text-[var(--muted)] tabular-nums">
                      0{i + 1}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[var(--ink)] leading-snug break-words">
                    {label}
                  </div>
                </motion.button>

                {i < nodes.length - 1 && (
                  <div className="flex sm:flex-row flex-col items-center justify-center shrink-0 px-0.5 py-0.5">
                    <div className="relative w-0.5 h-4 sm:w-7 sm:h-0.5 rounded-full bg-[var(--line)] overflow-hidden">
                      {(isPassed || isCurrent) && (
                        <motion.span
                          key={`pulse-${i}-${active}`}
                          initial={{ x: '-100%' }}
                          animate={{ x: '200%' }}
                          transition={{ duration: 0.85, ease: 'easeInOut', repeat: isCurrent ? Infinity : 0 }}
                          className="hidden sm:block absolute inset-y-0 w-4 rounded-full bg-[var(--pri)]"
                        />
                      )}
                      {isPassed && <span className="absolute inset-0 bg-[var(--green)]/60" />}
                    </div>
                    <ArrowRight className="hidden sm:block w-3.5 h-3.5 -ml-1 text-[var(--muted)]" />
                    <ArrowDown className="sm:hidden w-3.5 h-3.5 -mt-1 text-[var(--muted)]" />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        <div className="mt-4 pt-3 border-t border-[var(--line-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-[var(--dim)]">
            <span className="font-code font-semibold text-[var(--pri-text)] mr-1.5">
              Step {active + 1}/{nodes.length}
            </span>
            <span className="font-medium text-[var(--ink)]">{nodes[active]}</span>
          </div>
          <div className="text-[11px] text-[var(--muted)]">
            {active < nodes.length - 1
              ? `Feeds directly into "${nodes[active + 1]}"`
              : 'End of pipeline — result ready'}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. CELLS — Interactive Indexed Memory & Array Explorer                     */
/* -------------------------------------------------------------------------- */
function CellsVisual({
  items,
  startIndex,
  highlight,
}: {
  items: string[];
  startIndex: number;
  highlight: number;
}) {
  const uid = useId();
  const [selected, setSelected] = useState(Math.max(0, Math.min(items.length - 1, highlight)));
  const [showNegative, setShowNegative] = useState(false);

  useEffect(() => {
    setSelected(Math.max(0, Math.min(items.length - 1, highlight)));
  }, [highlight, items]);

  const currentIdx = showNegative ? selected - items.length : startIndex + selected;
  const currentVal = items[selected] ?? '';
  const typeInfo = inferValueType(currentVal);

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--line-subtle)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surface)]/70">
        <span className="text-[11px] font-semibold text-[var(--muted)]">
          Interactive index inspector · Click a slot to read its value
        </span>
        <div className="flex items-center gap-2">
          {startIndex === 0 && (
            <button
              type="button"
              onClick={() => setShowNegative((n) => !n)}
              className={`px-2 py-0.5 rounded-md border text-[11px] font-code transition-colors cursor-pointer ${
                showNegative
                  ? 'bg-[var(--pri-soft)] border-[var(--pri)]/40 text-[var(--pri-text)]'
                  : 'bg-[var(--surface)] border-[var(--line)] text-[var(--dim)] hover:text-[var(--ink)]'
              }`}
            >
              {showNegative ? 'Negative index (-1)' : 'Index from 0'}
            </button>
          )}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSelected((s) => (s - 1 + items.length) % items.length)}
              aria-label="Previous slot"
              className="p-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--ink)] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSelected((s) => (s + 1) % items.length)}
              aria-label="Next slot"
              className="p-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--ink)] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="p-4 lg:p-5 space-y-4">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-end justify-center gap-2.5">
          {items.map((val, i) => {
            const isSel = i === selected;
            const displayIdx = showNegative ? i - items.length : startIndex + i;
            return (
              <div key={`${val}-${i}`} className="flex flex-col items-center min-w-[82px] flex-1 max-w-[140px]">
                <div className="h-5 flex items-center justify-center mb-1">
                  {isSel ? (
                    <motion.span
                      layoutId={`cell-ptr-${uid}`}
                      transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                      className="text-[11px] font-code font-semibold text-[var(--pri-text)] flex items-center gap-0.5"
                    >
                      [{displayIdx}]
                    </motion.span>
                  ) : (
                    <span className="text-[11px] font-code text-[var(--muted)]">[{displayIdx}]</span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelected(i)}
                  className={`w-full rounded-xl border px-3 py-3 text-center font-code text-xs font-semibold transition-all cursor-pointer ${
                    isSel
                      ? 'bg-[var(--surface)] border-[var(--pri)] text-[var(--ink)] shadow-[0_6px_18px_-10px_rgba(229,77,46,0.45)] -translate-y-0.5'
                      : 'bg-[var(--surface)]/75 border-[var(--line)] text-[var(--dim)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span className="block truncate">{val}</span>
                </button>
              </div>
            );
          })}
        </div>

        <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-code">
          <div className="flex items-center gap-2">
            <span className="text-[var(--muted)]">sequence[{currentIdx}]</span>
            <ArrowRight className="w-3.5 h-3.5 text-[var(--pri)]" />
            <span className={`font-semibold ${typeInfo.colorClass}`}>{currentVal}</span>
          </div>
          <span className="text-[11px] text-[var(--muted)] tabular-nums">
            length = {items.length} · slot {selected + 1} of {items.length}
          </span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. KV — Interactive Key-Value & Variable Memory Inspector                  */
/* -------------------------------------------------------------------------- */
function KvVisual({ pairs }: { pairs: [string, string][] }) {
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    setActiveIdx(0);
  }, [pairs]);

  const activePair = pairs[activeIdx] || pairs[0];

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--line-subtle)] flex items-center justify-between gap-2 bg-[var(--surface)]/70">
        <span className="text-[11px] font-semibold text-[var(--muted)]">
          Memory bindings · Click a key to inspect its stored value
        </span>
        <span className="text-[11px] font-code text-[var(--muted)] tabular-nums">
          {pairs.length} {pairs.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      <div className="p-4 space-y-2">
        {pairs.map(([k, v], i) => {
          const isActive = i === activeIdx;
          const vType = inferValueType(v);
          return (
            <button
              key={`${k}-${i}`}
              type="button"
              onClick={() => setActiveIdx(i)}
              className={`w-full grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1.25fr)] items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                isActive
                  ? 'bg-[var(--surface)] border-[var(--pri)] shadow-xs'
                  : 'bg-[var(--surface)]/65 border-[var(--line)] hover:border-[var(--line-strong)]'
              }`}
            >
              <div className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--line-subtle)] font-code text-xs font-semibold text-[var(--ink)] truncate">
                {k}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <div className="relative w-8 sm:w-12 h-0.5 bg-[var(--line)] rounded-full overflow-hidden">
                  {isActive && (
                    <motion.span
                      initial={{ x: '-100%' }}
                      animate={{ x: '220%' }}
                      transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute inset-y-0 w-4 bg-[var(--pri)] rounded-full"
                    />
                  )}
                </div>
                <ArrowRight
                  className={`w-3.5 h-3.5 -ml-1 transition-colors ${
                    isActive ? 'text-[var(--pri)]' : 'text-[var(--muted)]'
                  }`}
                />
              </div>

              <div className="px-2.5 py-1.5 rounded-lg bg-[var(--code-bg)] border border-[var(--code-border)] font-code text-xs flex items-center justify-between gap-2 min-w-0">
                <span className={`font-semibold truncate ${vType.colorClass}`}>{v}</span>
                <span className="text-[10px] text-[var(--muted)] shrink-0 hidden sm:inline">{vType.label}</span>
              </div>
            </button>
          );
        })}

        {activePair && (
          <div className="pt-2 flex items-center justify-between text-xs text-[var(--dim)] px-1">
            <span>
              Looking up <code className="font-code text-[var(--ink)] font-semibold">{activePair[0]}</code> resolves to{' '}
              <code className="font-code text-[var(--pri-text)] font-semibold">{activePair[1]}</code>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. TABLE — Interactive Relational / Structured Data Explorer               */
/* -------------------------------------------------------------------------- */
function TableVisual({ headers, rows }: { headers: string[]; rows: string[][] }) {
  const [selectedRow, setSelectedRow] = useState(0);
  const [selectedCol, setSelectedCol] = useState<number | null>(null);

  useEffect(() => {
    setSelectedRow(0);
    setSelectedCol(null);
  }, [headers, rows]);

  const currentRow = rows[selectedRow];

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--line-subtle)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surface)]/70">
        <span className="text-[11px] font-semibold text-[var(--muted)]">
          Interactive data table · Click any row or column header to inspect
        </span>
        <span className="text-[11px] font-code text-[var(--muted)] tabular-nums">
          {rows.length} rows · {headers.length} columns
        </span>
      </div>

      <div className="p-4 space-y-3">
        <div className="overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--surface)]">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--surface-2)]">
                {headers.map((hd, c) => {
                  const colActive = selectedCol === c;
                  return (
                    <th key={hd} className="p-0">
                      <button
                        type="button"
                        onClick={() => setSelectedCol((prev) => (prev === c ? null : c))}
                        className={`w-full text-left px-3.5 py-2.5 font-semibold transition-colors cursor-pointer ${
                          colActive
                            ? 'text-[var(--pri-text)] bg-[var(--pri-soft)]'
                            : 'text-[var(--ink)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        {hd}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => {
                const isRowActive = r === selectedRow;
                return (
                  <tr
                    key={r}
                    onClick={() => setSelectedRow(r)}
                    className={`border-b last:border-b-0 border-[var(--line-subtle)] cursor-pointer transition-colors ${
                      isRowActive ? 'bg-[var(--soft)]' : 'hover:bg-[var(--surface-hover)]/60'
                    }`}
                  >
                    {row.map((cell, c) => (
                      <td
                        key={c}
                        className={`px-3.5 py-2.5 font-code transition-colors ${
                          selectedCol === c
                            ? 'bg-[var(--pri-soft)]/70 text-[var(--pri-text)] font-semibold'
                            : isRowActive
                              ? 'text-[var(--ink)] font-semibold'
                              : 'text-[var(--dim)]'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {currentRow && (
          <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3.5 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="font-semibold text-[var(--muted)]">Row {selectedRow + 1} record:</span>
            {headers.map((hd, i) => (
              <span key={hd} className="font-code">
                <span className="text-[var(--muted)]">{hd}:</span>{' '}
                <span className="text-[var(--ink)] font-semibold">{currentRow[i]}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. STACK — Interactive Layered Architecture / Call Stack Visualizer        */
/* -------------------------------------------------------------------------- */
function StackVisual({ layers }: { layers: string[] }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    setActive(0);
  }, [layers]);

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--line-subtle)] flex items-center justify-between gap-2 bg-[var(--surface)]/70">
        <span className="text-[11px] font-semibold text-[var(--muted)]">
          Layered architecture · Click a layer to focus
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActive((a) => Math.max(0, a - 1))}
            disabled={active === 0}
            className="px-2 py-0.5 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[11px] font-medium text-[var(--ink)] disabled:opacity-40 cursor-pointer"
          >
            Up
          </button>
          <button
            type="button"
            onClick={() => setActive((a) => Math.min(layers.length - 1, a + 1))}
            disabled={active === layers.length - 1}
            className="px-2 py-0.5 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[11px] font-medium text-[var(--ink)] disabled:opacity-40 cursor-pointer"
          >
            Down
          </button>
        </div>
      </div>

      <div className="p-4 lg:p-5 space-y-2 max-w-xl mx-auto">
        {layers.map((layer, i) => {
          const isActive = i === active;
          const role =
            i === 0 ? 'Top / Entry' : i === layers.length - 1 ? 'Base / Foundation' : `Layer ${i + 1}`;
          return (
            <div key={`${layer}-${i}`} className="space-y-1.5">
              <motion.button
                type="button"
                onClick={() => setActive(i)}
                animate={{
                  scale: isActive ? 1.015 : 0.99,
                  opacity: isActive ? 1 : 0.78,
                }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className={`w-full rounded-xl border px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[var(--surface)] border-[var(--pri)] shadow-[0_8px_22px_-12px_rgba(229,77,46,0.42)]'
                    : 'bg-[var(--surface)]/80 border-[var(--line)] hover:border-[var(--line-strong)]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-md text-[11px] font-code font-semibold flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-[var(--pri-soft)] text-[var(--pri-text)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--muted)]'
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className="text-xs sm:text-[13px] font-semibold text-[var(--ink)] leading-snug">
                    {layer}
                  </span>
                </div>
                <span className="text-[10px] font-code text-[var(--muted)] shrink-0 hidden sm:inline">
                  {role}
                </span>
              </motion.button>

              {i < layers.length - 1 && (
                <div className="flex justify-center">
                  <ArrowDown
                    className={`w-3.5 h-3.5 transition-colors ${
                      isActive ? 'text-[var(--pri)]' : 'text-[var(--line-strong)]'
                    }`}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. CYCLE — Interactive Orbital Feedback Loop Simulator                     */
/* -------------------------------------------------------------------------- */
function CycleVisual({ steps }: { steps: [string, string, string, string] }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    setActive(0);
    setPlaying(true);
  }, [steps]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setActive((prev) => (prev + 1) % 4);
    }, 1700);
    return () => window.clearInterval(id);
  }, [playing]);

  // Angles for 4 phases around the ring (top-left, top-right, bottom-right, bottom-left)
  const orbitAngles = [-135, -45, 45, 135];
  const angleRad = (orbitAngles[active] * Math.PI) / 180;
  const dotX = 50 + Math.cos(angleRad) * 34;
  const dotY = 50 + Math.sin(angleRad) * 34;

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--line-subtle)] flex items-center justify-between gap-2 bg-[var(--surface)]/70">
        <span className="text-[11px] font-semibold text-[var(--muted)]">
          Interactive loop · Repeats clockwise until done
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[11px] font-semibold text-[var(--ink)] cursor-pointer"
          >
            {playing ? <Pause className="w-3 h-3 text-[var(--pri)]" /> : <Play className="w-3 h-3 text-[var(--pri)] fill-current" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setActive((a) => (a + 1) % 4);
            }}
            className="px-2 py-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[11px] font-medium text-[var(--ink)] cursor-pointer"
          >
            Next phase
          </button>
        </div>
      </div>

      <div className="p-4 lg:p-5 grid grid-cols-1 md:grid-cols-[1fr_132px_1fr] items-center gap-4">
        <div className="space-y-3">
          <CycleNode index={0} label={steps[0]} active={active === 0} onClick={() => { setPlaying(false); setActive(0); }} />
          <CycleNode index={3} label={steps[3]} active={active === 3} onClick={() => { setPlaying(false); setActive(3); }} />
        </div>

        {/* Center live orbital dial */}
        <div className="relative w-[124px] h-[124px] mx-auto flex items-center justify-center">
          <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r="34"
              fill="none"
              stroke="var(--line)"
              strokeWidth="2.5"
              strokeDasharray="4 4"
            />
            <motion.circle
              animate={{ cx: dotX, cy: dotY }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              r="5.5"
              fill="var(--pri)"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
            <span className="text-[10px] font-code font-semibold text-[var(--muted)]">PHASE</span>
            <span className="text-base font-code font-bold text-[var(--ink)] tabular-nums">
              {active + 1}/4
            </span>
          </div>
        </div>

        <div className="space-y-3">
          <CycleNode index={1} label={steps[1]} active={active === 1} onClick={() => { setPlaying(false); setActive(1); }} />
          <CycleNode index={2} label={steps[2]} active={active === 2} onClick={() => { setPlaying(false); setActive(2); }} />
        </div>
      </div>
    </div>
  );
}

function CycleNode({
  index,
  label,
  active,
  onClick,
}: {
  index: number;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full rounded-xl border px-3.5 py-3 text-left flex items-center gap-2.5 transition-all cursor-pointer ${
        active
          ? 'bg-[var(--surface)] border-[var(--pri)] shadow-[0_6px_18px_-10px_rgba(229,77,46,0.4)]'
          : 'bg-[var(--surface)]/75 border-[var(--line)] hover:border-[var(--line-strong)]'
      }`}
    >
      <span
        className={`w-6 h-6 rounded-md text-[11px] font-code font-semibold flex items-center justify-center shrink-0 ${
          active
            ? 'bg-[var(--pri)] text-white'
            : 'bg-[var(--surface-subtle)] text-[var(--muted)]'
        }`}
      >
        {index + 1}
      </span>
      <span className="text-xs font-semibold text-[var(--ink)] leading-snug">{label}</span>
    </button>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. BOXMODEL — Live Interactive CSS Box Model Sandbox                       */
/* -------------------------------------------------------------------------- */
function BoxModelVisual() {
  const [margin, setMargin] = useState(18);
  const [border, setBorder] = useState(3);
  const [padding, setPadding] = useState(18);
  const [focus, setFocus] = useState<'margin' | 'border' | 'padding' | 'content'>('padding');

  const descriptions: Record<typeof focus, string> = {
    margin: 'Margin creates empty breathing room outside the element, pushing neighbors away.',
    border: 'Border wraps around the padding and content with a visible stroke.',
    padding: 'Padding adds cushion inside the border so text never touches the edges.',
    content: 'Content is the innermost box holding your text, images, or child elements.',
  };

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--line-subtle)] flex items-center justify-between gap-2 bg-[var(--surface)]/70">
        <span className="text-[11px] font-semibold text-[var(--muted)]">
          Live CSS Box Model · Drag sliders to feel how spacing changes
        </span>
        <button
          type="button"
          onClick={() => {
            setMargin(18);
            setBorder(3);
            setPadding(18);
          }}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>

      <div className="p-4 lg:p-5 grid grid-cols-1 md:grid-cols-[1.2fr_1fr] gap-5 items-center">
        {/* Live nested box */}
        <div className="flex items-center justify-center min-h-[195px] rounded-xl bg-[var(--surface)] border border-[var(--line)] p-3">
          <div
            onClick={() => setFocus('margin')}
            style={{ padding: `${margin}px` }}
            className={`relative rounded-xl border border-dashed transition-all cursor-pointer ${
              focus === 'margin'
                ? 'bg-amber-500/15 border-amber-500'
                : 'bg-amber-500/8 border-amber-500/45'
            }`}
          >
            <span className="absolute top-1 left-2 text-[9px] font-code font-semibold text-amber-600 dark:text-amber-400">
              margin {margin}px
            </span>

            <div
              onClick={(e) => {
                e.stopPropagation();
                setFocus('border');
              }}
              style={{ borderWidth: `${border}px` }}
              className={`rounded-lg border-solid transition-all cursor-pointer ${
                focus === 'border' ? 'border-[var(--pri)]' : 'border-slate-700 dark:border-slate-300'
              }`}
            >
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  setFocus('padding');
                }}
                style={{ padding: `${padding}px` }}
                className={`relative rounded-[5px] transition-all cursor-pointer ${
                  focus === 'padding' ? 'bg-sky-500/20' : 'bg-sky-500/10'
                }`}
              >
                <span className="absolute top-0.5 left-1.5 text-[9px] font-code font-semibold text-sky-700 dark:text-sky-300">
                  padding {padding}px
                </span>

                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    setFocus('content');
                  }}
                  className={`rounded px-4 py-2.5 text-center font-code text-xs font-semibold border transition-all cursor-pointer ${
                    focus === 'content'
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--surface)] border-emerald-500/45 text-[var(--ink)]'
                  }`}
                >
                  Content
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive sliders & live CSS readout */}
        <div className="space-y-3.5">
          <label className="block space-y-1">
            <div className="flex justify-between text-xs font-code">
              <span className="font-semibold text-amber-600 dark:text-amber-400">margin</span>
              <span className="text-[var(--ink)] tabular-nums">{margin}px</span>
            </div>
            <input
              type="range"
              min={4}
              max={28}
              value={margin}
              onChange={(e) => {
                setMargin(Number(e.target.value));
                setFocus('margin');
              }}
              className="w-full accent-[var(--pri)] cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs font-code">
              <span className="font-semibold text-[var(--pri-text)]">border</span>
              <span className="text-[var(--ink)] tabular-nums">{border}px</span>
            </div>
            <input
              type="range"
              min={1}
              max={8}
              value={border}
              onChange={(e) => {
                setBorder(Number(e.target.value));
                setFocus('border');
              }}
              className="w-full accent-[var(--pri)] cursor-pointer"
            />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between text-xs font-code">
              <span className="font-semibold text-sky-600 dark:text-sky-400">padding</span>
              <span className="text-[var(--ink)] tabular-nums">{padding}px</span>
            </div>
            <input
              type="range"
              min={6}
              max={28}
              value={padding}
              onChange={(e) => {
                setPadding(Number(e.target.value));
                setFocus('padding');
              }}
              className="w-full accent-[var(--pri)] cursor-pointer"
            />
          </label>

          <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] p-3 text-xs text-[var(--dim)] leading-relaxed">
            <strong className="font-semibold text-[var(--ink)] capitalize">{focus}:</strong>{' '}
            {descriptions[focus]}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 8. BRANCH — Interactive Git Commit Graph Explorer                          */
/* -------------------------------------------------------------------------- */
function BranchVisual({
  mainCommits,
  featCommits,
}: {
  mainCommits: string[];
  featCommits: string[];
}) {
  const [selected, setSelected] = useState<{ branch: 'main' | 'feature'; idx: number }>({
    branch: 'feature',
    idx: Math.max(0, featCommits.length - 1),
  });

  useEffect(() => {
    setSelected({ branch: 'feature', idx: Math.max(0, featCommits.length - 1) });
  }, [featCommits, mainCommits]);

  const branchPointX = 68 + Math.min(1, mainCommits.length - 1) * 96;
  const activeX =
    selected.branch === 'main'
      ? 68 + selected.idx * 96
      : branchPointX + 76 + selected.idx * 96;
  const activeY = selected.branch === 'main' ? 44 : 102;
  const activeLabel =
    selected.branch === 'main'
      ? mainCommits[selected.idx] || 'commit'
      : featCommits[selected.idx] || 'commit';

  const svgWidth = Math.max(
    440,
    68 + mainCommits.length * 96,
    branchPointX + 76 + featCommits.length * 96 + 40,
  );

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--line-subtle)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surface)]/70">
        <span className="text-[11px] font-semibold text-[var(--muted)]">
          Interactive Git graph · Click any commit or switch branch
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelected({ branch: 'main', idx: mainCommits.length - 1 })}
            className={`px-2.5 py-1 rounded-md border text-[11px] font-code font-semibold cursor-pointer transition-colors ${
              selected.branch === 'main'
                ? 'bg-[var(--sky-soft)] border-[var(--sky)] text-[var(--sky-deep)] dark:text-[var(--sky)]'
                : 'bg-[var(--surface)] border-[var(--line)] text-[var(--dim)]'
            }`}
          >
            main
          </button>
          <button
            type="button"
            onClick={() => setSelected({ branch: 'feature', idx: featCommits.length - 1 })}
            className={`px-2.5 py-1 rounded-md border text-[11px] font-code font-semibold cursor-pointer transition-colors ${
              selected.branch === 'feature'
                ? 'bg-[var(--pri-soft)] border-[var(--pri)] text-[var(--pri-text)]'
                : 'bg-[var(--surface)] border-[var(--line)] text-[var(--dim)]'
            }`}
          >
            feature
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3">
        <div className="overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgWidth} 142`}
            className="w-full h-auto min-w-[380px] max-h-40"
            role="img"
            aria-label="Interactive Git commit graph"
          >
            {/* Main track */}
            <line
              x1="44"
              y1="44"
              x2={68 + Math.max(0, mainCommits.length - 1) * 96 + 24}
              y2="44"
              stroke="var(--sky)"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.7"
            />
            <text
              x="16"
              y="48"
              fontFamily="JetBrains Mono, monospace"
              fontSize="11"
              fontWeight="600"
              fill="var(--diag-dim)"
            >
              main
            </text>

            {/* Feature curve */}
            <path
              d={`M ${branchPointX} 44 C ${branchPointX + 34} 44, ${branchPointX + 34} 102, ${branchPointX + 76} 102 L ${branchPointX + 76 + Math.max(0, featCommits.length - 1) * 96 + 24} 102`}
              fill="none"
              stroke="var(--pri)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <text
              x={branchPointX + 68}
              y="132"
              fontFamily="JetBrains Mono, monospace"
              fontSize="11"
              fontWeight="600"
              fill="var(--diag-accent-text)"
            >
              feature
            </text>

            {/* Animated HEAD indicator */}
            <motion.g
              animate={{ x: activeX, y: activeY }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            >
              <circle cx="0" cy="0" r="16" fill="var(--pri)" opacity="0.16" />
            </motion.g>

            {/* Main commit nodes */}
            {mainCommits.map((label, i) => {
              const cx = 68 + i * 96;
              const isSel = selected.branch === 'main' && selected.idx === i;
              return (
                <g
                  key={`m-${i}`}
                  onClick={() => setSelected({ branch: 'main', idx: i })}
                  className="cursor-pointer"
                >
                  <circle
                    cx={cx}
                    cy="44"
                    r={isSel ? 11 : 9}
                    fill={isSel ? 'var(--sky)' : 'var(--diag-surface)'}
                    stroke="var(--sky)"
                    strokeWidth="2.5"
                  />
                  <text
                    x={cx}
                    y="22"
                    textAnchor="middle"
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="11"
                    fontWeight={isSel ? '700' : '500'}
                    fill="var(--diag-ink)"
                  >
                    {label}
                  </text>
                </g>
              );
            })}

            {/* Feature commit nodes */}
            {featCommits.map((label, i) => {
              const cx = branchPointX + 76 + i * 96;
              const isSel = selected.branch === 'feature' && selected.idx === i;
              return (
                <g
                  key={`f-${i}`}
                  onClick={() => setSelected({ branch: 'feature', idx: i })}
                  className="cursor-pointer"
                >
                  <circle
                    cx={cx}
                    cy="102"
                    r={isSel ? 11 : 9}
                    fill={isSel ? 'var(--pri)' : 'var(--diag-surface)'}
                    stroke="var(--pri)"
                    strokeWidth="2.5"
                  />
                  <text
                    x={cx}
                    y="82"
                    textAnchor="middle"
                    fontFamily="JetBrains Mono, monospace"
                    fontSize="11"
                    fontWeight={isSel ? '700' : '500'}
                    fill="var(--diag-accent-text)"
                  >
                    {label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-code">
          <div>
            <span className="text-[var(--pri-text)] font-semibold">HEAD</span>
            <span className="text-[var(--muted)] mx-1.5">-&gt;</span>
            <span className="text-[var(--ink)] font-semibold">
              {selected.branch} ({activeLabel})
            </span>
          </div>
          <span className="font-sans text-[11px] text-[var(--muted)]">
            {selected.branch === 'feature'
              ? 'Isolated work — main stays untouched until merged'
              : 'Stable main timeline'}
          </span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. TRACE — Interactive Step-by-Step Code Execution Debugger                */
/* -------------------------------------------------------------------------- */
function TraceVisual({
  lines,
}: {
  lines: { code: string; state: string; active?: boolean }[];
}) {
  const defaultIdx = Math.max(
    0,
    lines.findIndex((l) => l.active),
  );
  const [step, setStep] = useState(defaultIdx);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    setStep(Math.max(0, lines.findIndex((l) => l.active)));
    setPlaying(false);
  }, [lines]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStep((prev) => {
        if (prev >= lines.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1250);
    return () => window.clearInterval(id);
  }, [playing, lines.length]);

  const current = lines[step] || lines[0];

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-2)] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[var(--line-subtle)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surface)]/70">
        <span className="text-[11px] font-semibold text-[var(--muted)]">
          Step-by-step execution trace · Watch memory change line by line
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setStep(0);
            }}
            aria-label="Restart trace"
            className="p-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--ink)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setStep((s) => Math.max(0, s - 1));
            }}
            disabled={step === 0}
            aria-label="Step back"
            className="p-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--ink)] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!playing && step === lines.length - 1) setStep(0);
              setPlaying((p) => !p);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[11px] font-semibold text-[var(--ink)] cursor-pointer"
          >
            {playing ? <Pause className="w-3 h-3 text-[var(--pri)]" /> : <Play className="w-3 h-3 text-[var(--pri)] fill-current" />}
            {playing ? 'Pause' : 'Step play'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setStep((s) => Math.min(lines.length - 1, s + 1));
            }}
            disabled={step === lines.length - 1}
            aria-label="Step forward"
            className="p-1 rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--ink)] disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-4 grid grid-cols-1 md:grid-cols-[1.35fr_1fr] gap-4 items-stretch">
        {/* Code execution lines */}
        <div className="rounded-xl border border-[var(--code-border)] bg-[var(--code-bg)] overflow-hidden divide-y divide-[var(--line-subtle)]">
          {lines.map((ln, i) => {
            const isCurrent = i === step;
            const isDone = i < step;
            return (
              <button
                key={`${ln.code}-${i}`}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStep(i);
                }}
                className={`w-full text-left px-3 py-2.5 font-code text-xs flex items-center gap-2.5 transition-colors cursor-pointer ${
                  isCurrent
                    ? 'bg-[var(--pri-soft)] text-[var(--ink)] font-semibold'
                    : isDone
                      ? 'text-[var(--dim)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink)]'
                }`}
              >
                <span className="w-4 text-[10px] tabular-nums shrink-0 text-[var(--muted)]">
                  {isCurrent ? <span className="text-[var(--pri)]">▶</span> : i + 1}
                </span>
                <code className="truncate">{ln.code}</code>
              </button>
            );
          })}
        </div>

        {/* Live state watch box */}
        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-[var(--muted)] tabular-nums">
              Line {step + 1} of {lines.length} · Memory state
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="rounded-lg bg-[var(--green-soft)] border border-[var(--green)]/35 px-3 py-2.5 font-code text-xs font-semibold text-[var(--green-dark)] break-words"
              >
                {current?.state}
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="space-y-1">
            <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
              <div
                className="h-full rounded-full progress-fill-live transition-all duration-300"
                style={{ width: `${Math.round(((step + 1) / lines.length) * 100)}%` }}
              />
            </div>
            <div className="text-[11px] text-[var(--muted)]">
              Click any line on the left to jump directly to that execution state.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
