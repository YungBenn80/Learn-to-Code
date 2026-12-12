export type CourseId =
  | 'python'
  | 'devtools'
  | 'web'
  | 'js'
  | 'react'
  | 'backend'
  | 'mobile'
  | 'ai'
  | 'bughunt'
  | 'projects';

export type TabId = 'paths' | CourseId | 'sandbox' | 'review' | 'security';

export type CodeLang = 'py' | 'js' | 'html';

export type VisualSpec =
  | { kind: 'flow'; nodes: string[]; accentIndex: number }
  | { kind: 'cells'; items: string[]; startIndex: number; highlight: number }
  | { kind: 'kv'; pairs: [string, string][] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'stack'; layers: string[] }
  | { kind: 'cycle'; steps: [string, string, string, string] }
  | { kind: 'boxmodel' }
  | { kind: 'branch'; mainCommits: string[]; featCommits: string[] }
  | { kind: 'trace'; lines: { code: string; state: string; active?: boolean }[] };

export interface TeachStep {
  t: 'teach';
  title: string;
  text: string;
  code?: string;
  lang?: 'py' | 'js' | 'html' | 'none';
  vis?: VisualSpec;
}

export interface QuizStep {
  t: 'quiz';
  q: string;
  options: string[];
  correct: number;
  why: string;
  code?: string;
  lang?: 'py' | 'js' | 'html' | 'none';
}

export interface FillStep {
  t: 'fill';
  q: string;
  code: string; // contains ___
  answers: string[];
  why: string;
  choices?: string[];
}

export interface AssembleStep {
  t: 'assemble';
  q: string;
  /** Optional read-only context lines shown above the line being assembled */
  context?: string;
  /** Exact ordered code tokens that solve the exercise */
  solution: string[];
  /** Shuffled bank of selectable tokens (includes all solution tokens + distractors) */
  tokens: string[];
  /** Separator used to preview assembled code cleanly */
  joinWith?: '' | ' ';
  why: string;
  lang?: 'py' | 'js' | 'html' | 'none';
}

export interface SpotStep {
  t: 'spot';
  q: string;
  /** Multi-line code block where learners tap the target or buggy line */
  code: string;
  /** 0-based line index of the correct line */
  correctLine: number;
  why: string;
  lang?: 'py' | 'js' | 'html' | 'none';
}

export interface PracticeStep {
  t: 'practice';
  text: string;
  starter: string;
  check: string;
  expected: string;
  hint: string;
  solution: string;
  lang?: 'py' | 'js';
}

export interface WebStep {
  t: 'web';
  text: string;
  starter: string;
  must: string[]; // case-insensitive regex patterns
  hint: string;
  solution: string;
}

export interface TryStep {
  t: 'try';
  text: string;
  commands: string[];
  checklist: string[];
}

export type LessonStep =
  | TeachStep
  | QuizStep
  | AssembleStep
  | SpotStep
  | FillStep
  | PracticeStep
  | WebStep
  | TryStep;

export interface Lesson {
  id: string;
  course: CourseId;
  title: string;
  kind: string;
  goal: string;
  steps: LessonStep[];
}

export interface CourseMeta {
  id: CourseId;
  name: string;
  shortName: string;
  prefix: string;
  accent: string;
  softBg: string;
  group: 'foundations' | 'web' | 'building' | 'ai';
  aboutSummary: string;
  aboutLearn: string[];
  honestNote: string;
}

export interface LearningPath {
  id: string;
  title: string;
  summary: string;
  featured?: boolean;
  stages?: string[];
  lessonIds: string[];
}

export interface StepAnswer {
  ok: boolean;
  code?: string;
  value?: string;
  skipped?: boolean;
}

export interface LessonProgressRecord {
  stepIndex: number;
  answers: Record<string, StepAnswer>;
  completed: boolean;
}

export interface UserProgressState {
  done: string[];
  bookmarks: string[];
  streak: number;
  lastAt: number;
  lastLessonId: string;
  introOpen: Record<string, boolean>;
  sandboxPy: string;
  sandboxJs: string;
  sandboxHtml: string;
  easterEggClicks: number;
  easterEggUnlocked: boolean;
  lessons: Record<string, LessonProgressRecord>;
}
