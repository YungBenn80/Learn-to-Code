import type {
  AssembleStep,
  FillStep,
  PracticeStep,
  QuizStep,
  SpotStep,
  TeachStep,
  TryStep,
  VisualSpec,
  WebStep,
} from '../../types/course';

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let seed = hashSeed(seedStr) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function T(title: string, text: string, code?: string, vis?: VisualSpec): TeachStep {
  return {
    t: 'teach',
    title,
    text,
    code,
    lang: code ? (code.trimStart().startsWith('<') ? 'html' : 'py') : 'none',
    vis,
  };
}

export function TJ(title: string, text: string, code?: string, vis?: VisualSpec): TeachStep {
  return { t: 'teach', title, text, code, lang: code ? 'js' : 'none', vis };
}

export function TN(title: string, text: string, code?: string, vis?: VisualSpec): TeachStep {
  return { t: 'teach', title, text, code, lang: 'none', vis };
}

export function Q(
  q: string,
  options: string[],
  correct: number,
  why: string,
  code?: string,
  lang?: 'py' | 'js' | 'html' | 'none',
): QuizStep {
  return { t: 'quiz', q, options, correct, why, code, lang };
}

export function F(
  q: string,
  code: string,
  answers: string | string[],
  why: string,
  choices?: string[],
): FillStep {
  return {
    t: 'fill',
    q,
    code,
    answers: Array.isArray(answers) ? answers : [answers],
    why,
    choices,
  };
}

export function A(
  q: string,
  solution: string[],
  distractors: string[],
  why: string,
  opts?: {
    context?: string;
    joinWith?: '' | ' ';
    lang?: 'py' | 'js' | 'html' | 'none';
  },
): AssembleStep {
  const rawBank = [...solution, ...distractors];
  const shuffled = deterministicShuffle(rawBank, `${q}|${solution.join('|')}`);
  // Ensure the shuffled bank never starts with the exact solution prefix when length > 1
  if (
    shuffled.length > 1 &&
    solution.every((tok, idx) => shuffled[idx] === tok)
  ) {
    const first = shuffled.shift();
    if (first !== undefined) shuffled.push(first);
  }
  return {
    t: 'assemble',
    q,
    context: opts?.context,
    solution,
    tokens: shuffled,
    joinWith: opts?.joinWith ?? ' ',
    why,
    lang: opts?.lang ?? 'py',
  };
}

export function S(
  q: string,
  code: string,
  correctLine: number,
  why: string,
  lang: 'py' | 'js' | 'html' | 'none' = 'py',
): SpotStep {
  return {
    t: 'spot',
    q,
    code,
    correctLine,
    why,
    lang,
  };
}

export function P(
  text: string,
  starter: string,
  check: string,
  expected: string,
  hint: string,
  solution: string,
): PracticeStep {
  return { t: 'practice', lang: 'py', text, starter, check, expected, hint, solution };
}

export function PJ(
  text: string,
  starter: string,
  check: string,
  expected: string,
  hint: string,
  solution: string,
): PracticeStep {
  return { t: 'practice', lang: 'js', text, starter, check, expected, hint, solution };
}

export function W(
  text: string,
  starter: string,
  must: string[],
  hint: string,
  solution: string,
): WebStep {
  return { t: 'web', text, starter, must, hint, solution };
}

export function TRY(text: string, commands: string[], checklist: string[]): TryStep {
  return { t: 'try', text, commands, checklist };
}
