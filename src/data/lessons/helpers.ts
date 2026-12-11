import type {
  FillStep,
  PracticeStep,
  QuizStep,
  TeachStep,
  TryStep,
  VisualSpec,
  WebStep,
} from '../../types/course';

export function T(title: string, text: string, code?: string, vis?: VisualSpec): TeachStep {
  return { t: 'teach', title, text, code, lang: code ? (code.trimStart().startsWith('<') ? 'html' : 'py') : 'none', vis };
}

export function TJ(title: string, text: string, code?: string, vis?: VisualSpec): TeachStep {
  return { t: 'teach', title, text, code, lang: code ? 'js' : 'none', vis };
}

export function TN(title: string, text: string, code?: string, vis?: VisualSpec): TeachStep {
  return { t: 'teach', title, text, code, lang: 'none', vis };
}

export function Q(q: string, options: string[], correct: number, why: string): QuizStep {
  return { t: 'quiz', q, options, correct, why };
}

export function F(q: string, code: string, answers: string | string[], why: string): FillStep {
  return {
    t: 'fill',
    q,
    code,
    answers: Array.isArray(answers) ? answers : [answers],
    why,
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
