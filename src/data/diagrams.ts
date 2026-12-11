import type { VisualSpec } from '../types/course';

// Structured interactive visual specifications rendered by InteractiveVisual.tsx:
// FLOW, CELLS, KV, TABLE, STACK, CYCLE, BOXMODEL, BRANCH, TRACE

export function FLOW(nodes: string[], accentIndex = 0): VisualSpec {
  return { kind: 'flow', nodes, accentIndex: accentIndex < 0 ? 0 : accentIndex };
}

export function CELLS(items: string[], startIndex = 0, highlight = 0): VisualSpec {
  return { kind: 'cells', items, startIndex, highlight: highlight < 0 ? 0 : highlight };
}

export function KV(pairs: [string, string][]): VisualSpec {
  return { kind: 'kv', pairs };
}

export function TABLE(headers: string[], rows: string[][]): VisualSpec {
  return { kind: 'table', headers, rows };
}

export function STACK(layers: string[]): VisualSpec {
  return { kind: 'stack', layers };
}

export function CYCLE(steps: [string, string, string, string]): VisualSpec {
  return { kind: 'cycle', steps };
}

export function BOXMODEL(): VisualSpec {
  return { kind: 'boxmodel' };
}

export function BRANCH(mainCommits: string[], featCommits: string[]): VisualSpec {
  return { kind: 'branch', mainCommits, featCommits };
}

export function TRACE(lines: { code: string; state: string; active?: boolean }[]): VisualSpec {
  return { kind: 'trace', lines };
}
