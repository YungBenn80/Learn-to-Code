import { COURSES, PATHS } from './curriculumMeta';
import { LESSONS_BY_COURSE } from './lessons';
import { loadSecurityAuditStats } from '../components/SecurityAuditModule';
import { getHabitStreakSummary, loadDailyHabitState } from '../lib/habitTracker';
import type { UserProgressState } from '../types/course';

export const API_PLAYGROUND_STORAGE_KEY = 'learn_to_code_api_playground_v1';
export const API_PLAYGROUND_EVENT = 'learn-to-code-api-playground-updated';
export const CELEBRATED_MILESTONES_KEY = 'learn_to_code_celebrated_milestones_v1';

export interface ApiPlaygroundStats {
  completedMissionIds: string[];
  requestsSent: number;
  customRoutesCreated: number;
}

export function loadApiPlaygroundStats(): ApiPlaygroundStats {
  try {
    const raw = localStorage.getItem(API_PLAYGROUND_STORAGE_KEY);
    if (!raw) {
      return { completedMissionIds: [], requestsSent: 0, customRoutesCreated: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<ApiPlaygroundStats>;
    return {
      completedMissionIds: Array.isArray(parsed.completedMissionIds)
        ? Array.from(new Set(parsed.completedMissionIds.filter((v): v is string => typeof v === 'string')))
        : [],
      requestsSent: typeof parsed.requestsSent === 'number' ? parsed.requestsSent : 0,
      customRoutesCreated: typeof parsed.customRoutesCreated === 'number' ? parsed.customRoutesCreated : 0,
    };
  } catch {
    return { completedMissionIds: [], requestsSent: 0, customRoutesCreated: 0 };
  }
}

export function saveApiPlaygroundStats(stats: ApiPlaygroundStats): void {
  try {
    localStorage.setItem(API_PLAYGROUND_STORAGE_KEY, JSON.stringify(stats));
    window.dispatchEvent(new Event(API_PLAYGROUND_EVENT));
  } catch {
    // ignore storage errors
  }
}

export type MilestoneIconKey =
  | 'rocket'
  | 'flame'
  | 'code'
  | 'bug'
  | 'layers'
  | 'compass'
  | 'server'
  | 'shield'
  | 'key'
  | 'trophy'
  | 'award';

export type MilestoneTone = 'emerald' | 'coral' | 'sky' | 'amber' | 'indigo';

export interface MilestoneBadgeDefinition {
  id: string;
  title: string;
  subtitle: string;
  requirement: string;
  icon: MilestoneIconKey;
  tone: MilestoneTone;
  tokens: string[];
  evaluate: (ctx: MilestoneEvalContext) => { unlocked: boolean; current: number; target: number };
}

export interface MilestoneEvalContext {
  progress: UserProgressState;
  apiStats: ApiPlaygroundStats;
  securityClearedCount: number;
  securityLabsDone: number;
  zeroTrustCompleted: boolean;
  dailyStreakBest: number;
}

export interface EvaluatedMilestone {
  id: string;
  kind: 'badge' | 'module' | 'path';
  title: string;
  subtitle: string;
  requirement: string;
  icon: MilestoneIconKey;
  tone: MilestoneTone;
  tokens: string[];
  unlocked: boolean;
  current: number;
  target: number;
}

export const MILESTONE_BADGES: MilestoneBadgeDefinition[] = [
  {
    id: 'badge-first-win',
    title: 'First Code Shipped',
    subtitle: 'Completed your very first interactive lesson and started building real muscle memory.',
    requirement: 'Complete 1 lesson',
    icon: 'rocket',
    tone: 'emerald',
    tokens: ['Hello!', '200 OK', 'SHIPPED', '✓'],
    evaluate: ({ progress }) => ({
      unlocked: progress.done.length >= 1,
      current: Math.min(progress.done.length, 1),
      target: 1,
    }),
  },
  {
    id: 'badge-streak-3',
    title: 'Momentum Builder',
    subtitle: 'Kept your coding streak alive across 3 consecutive completions.',
    requirement: 'Reach a 3-lesson streak',
    icon: 'flame',
    tone: 'coral',
    tokens: ['3x STREAK', 'CONSISTENT', 'FLOW', '++'],
    evaluate: ({ progress }) => ({
      unlocked: progress.streak >= 3,
      current: Math.min(progress.streak, 3),
      target: 3,
    }),
  },
  {
    id: 'badge-streak-7',
    title: '7-Day Coding Habit',
    subtitle: 'Coded 7 days in a row — you have built a rock-solid weekly engineering rhythm.',
    requirement: 'Reach a 7-day daily coding streak',
    icon: 'flame',
    tone: 'coral',
    tokens: ['7 DAYS', 'DAILY HABIT', 'CONSISTENT', 'STREAK ✓'],
    evaluate: ({ dailyStreakBest }) => ({
      unlocked: dailyStreakBest >= 7,
      current: Math.min(dailyStreakBest, 7),
      target: 7,
    }),
  },
  {
    id: 'badge-streak-30',
    title: '30-Day Master Builder',
    subtitle: 'Sustained a full 30-day daily coding habit — true long-term consistency and craft.',
    requirement: 'Reach a 30-day daily coding streak',
    icon: 'trophy',
    tone: 'amber',
    tokens: ['30 DAYS', 'IRON CODER', 'UNSTOPPABLE', '★'],
    evaluate: ({ dailyStreakBest }) => ({
      unlocked: dailyStreakBest >= 30,
      current: Math.min(dailyStreakBest, 30),
      target: 30,
    }),
  },
  {
    id: 'badge-code-reader',
    title: 'Calm Code Reader',
    subtitle: 'Finished 5 lessons — you read syntax, trace bugs, and inspect code instead of guessing.',
    requirement: 'Complete 5 lessons',
    icon: 'code',
    tone: 'sky',
    tokens: ['5 DONE', 'READ DIFF', '{ }', '=>'],
    evaluate: ({ progress }) => ({
      unlocked: progress.done.length >= 5,
      current: Math.min(progress.done.length, 5),
      target: 5,
    }),
  },
  {
    id: 'badge-api-inspector',
    title: 'API Payload Inspector',
    subtitle: 'Mastered live REST requests, JSON payloads, HTTP status codes, and custom mock endpoints.',
    requirement: 'Clear all 4 Backend API Playground missions',
    icon: 'server',
    tone: 'indigo',
    tokens: ['200 OK', '201 CREATED', 'JSON', 'REST ✓'],
    evaluate: ({ apiStats }) => ({
      unlocked: apiStats.completedMissionIds.length >= 4,
      current: Math.min(apiStats.completedMissionIds.length, 4),
      target: 4,
    }),
  },
  {
    id: 'badge-security-guardian',
    title: 'Security Hardener',
    subtitle: 'Caught and neutralized real security threats across quizzes and live defense simulations.',
    requirement: 'Mitigate 5 security threats or finish a Security Lab',
    icon: 'shield',
    tone: 'emerald',
    tokens: ['XSS ✓', 'SQLi ✓', 'HMAC', 'LOCKED'],
    evaluate: ({ securityClearedCount, securityLabsDone }) => ({
      unlocked: securityClearedCount >= 5 || securityLabsDone >= 1,
      current: securityLabsDone >= 1 ? 5 : Math.min(securityClearedCount, 5),
      target: 5,
    }),
  },
  {
    id: 'badge-zero-trust',
    title: 'Zero Trust Architect',
    subtitle: 'Verified JWT signatures, enforced least-privilege OAuth2 scopes, and mitigated API gateway traffic spikes.',
    requirement: 'Complete the API Gateway & Zero Trust module',
    icon: 'key',
    tone: 'sky',
    tokens: ['ZERO TRUST', 'RS256 ✓', 'SCOPES', '429 GUARD'],
    evaluate: ({ zeroTrustCompleted }) => ({
      unlocked: zeroTrustCompleted,
      current: zeroTrustCompleted ? 1 : 0,
      target: 1,
    }),
  },
  {
    id: 'badge-track-finisher',
    title: 'Track Finisher',
    subtitle: 'Completed 100% of an entire subject track from start to finish.',
    requirement: 'Complete all lessons in any track',
    icon: 'award',
    tone: 'amber',
    tokens: ['100% TRACK', 'MASTERED', 'CLEAR', '★'],
    evaluate: ({ progress }) => {
      const doneSet = new Set(progress.done);
      let bestPct = 0;
      let anyFull = false;
      for (const c of COURSES) {
        const list = LESSONS_BY_COURSE[c.id] || [];
        if (list.length === 0) continue;
        const doneCount = list.filter((l) => doneSet.has(l.id)).length;
        if (doneCount === list.length) anyFull = true;
        bestPct = Math.max(bestPct, Math.round((doneCount / list.length) * 100));
      }
      return {
        unlocked: anyFull,
        current: anyFull ? 100 : bestPct,
        target: 100,
      };
    },
  },
  {
    id: 'badge-bug-hunter',
    title: 'Bug Hunter',
    subtitle: 'Tracked down and repaired 3 realistic AI-generated bugs across frontend and backend code.',
    requirement: 'Complete 3 Bug Hunt lessons',
    icon: 'bug',
    tone: 'amber',
    tokens: ['BUG FIXED', 'DIFF ✓', 'TRACE', 'CLEAN'],
    evaluate: ({ progress }) => {
      const doneSet = new Set(progress.done);
      const bugLessons = LESSONS_BY_COURSE.bughunt || [];
      const count = bugLessons.filter((l) => doneSet.has(l.id)).length;
      return {
        unlocked: count >= 3,
        current: Math.min(count, 3),
        target: 3,
      };
    },
  },
  {
    id: 'badge-ai-supervisor',
    title: 'AI Code Supervisor',
    subtitle: 'Completed 25 lessons across frontend, backend, debugging, and AI supervision.',
    requirement: 'Complete 25 lessons',
    icon: 'layers',
    tone: 'coral',
    tokens: ['25 LESSONS', 'FULL-STACK', 'PILOT', 'SHIP ✓'],
    evaluate: ({ progress }) => ({
      unlocked: progress.done.length >= 25,
      current: Math.min(progress.done.length, 25),
      target: 25,
    }),
  },
];

export function evaluateAllMilestones(progress: UserProgressState): {
  badges: EvaluatedMilestone[];
  modules: EvaluatedMilestone[];
  paths: EvaluatedMilestone[];
  allUnlocked: EvaluatedMilestone[];
} {
  const apiStats = loadApiPlaygroundStats();
  const secStats = loadSecurityAuditStats();
  const securityLabsDone =
    (secStats.zeroDayClearedIds.length > 0 ? 1 : 0) +
    (secStats.zeroTrustCompleted ? 1 : 0) +
    (secStats.ddosClearedIds.length > 0 ? 1 : 0) +
    (secStats.webhookLabCompleted ? 1 : 0) +
    (secStats.redisLabCompleted ? 1 : 0);

  const habitSummary = getHabitStreakSummary(loadDailyHabitState(), progress.streak);
  const dailyStreakBest = Math.max(habitSummary.currentDayStreak, habitSummary.longestStreak);

  const ctx: MilestoneEvalContext = {
    progress,
    apiStats,
    securityClearedCount: secStats.clearedIds.length,
    securityLabsDone,
    zeroTrustCompleted: secStats.zeroTrustCompleted,
    dailyStreakBest,
  };

  const badges: EvaluatedMilestone[] = MILESTONE_BADGES.map((def) => {
    const res = def.evaluate(ctx);
    return {
      id: def.id,
      kind: 'badge',
      title: def.title,
      subtitle: def.subtitle,
      requirement: def.requirement,
      icon: def.icon,
      tone: def.tone,
      tokens: def.tokens,
      unlocked: res.unlocked,
      current: res.current,
      target: res.target,
    };
  });

  const doneSet = new Set(progress.done);
  const modules: EvaluatedMilestone[] = [];
  for (const c of COURSES) {
    const list = LESSONS_BY_COURSE[c.id] || [];
    for (let i = 0; i < list.length; i += 6) {
      const chunk = list.slice(i, i + 6);
      if (chunk.length === 0) continue;
      const modNum = Math.floor(i / 6) + 1;
      const doneCount = chunk.filter((l) => doneSet.has(l.id)).length;
      const startNum = i + 1;
      const endNum = i + chunk.length;
      modules.push({
        id: `module-complete-${c.id}-${modNum}`,
        kind: 'module',
        title: `${c.name} · Module ${modNum} Complete`,
        subtitle: `You mastered all ${chunk.length} lessons in Module ${modNum} (Lessons ${startNum}–${endNum}) of ${c.name}.`,
        requirement: `${c.shortName} · Lessons ${startNum}–${endNum}`,
        icon: 'award',
        tone: 'emerald',
        tokens: [`MOD ${modNum} ✓`, `${chunk.length}/${chunk.length}`, c.shortName.toUpperCase(), 'CLEAR'],
        unlocked: doneCount === chunk.length,
        current: doneCount,
        target: chunk.length,
      });
    }
  }

  const paths: EvaluatedMilestone[] = PATHS.map((p) => {
    const total = p.lessonIds.length;
    const completedCount = p.lessonIds.filter((id) => doneSet.has(id)).length;
    const unlocked = total > 0 && completedCount === total;
    return {
      id: `path-complete-${p.id}`,
      kind: 'path',
      title: p.title,
      subtitle: `You finished every single lesson in the ${p.title} route — ready to build and audit real projects end to end.`,
      requirement: `Complete all ${total} lessons in this path`,
      icon: p.featured ? 'trophy' : 'compass',
      tone: p.featured ? 'amber' : 'emerald',
      tokens: ['PATH 100%', 'FULL ROUTE', 'GRADUATED', 'SHIP IT', '200 OK', '★'],
      unlocked,
      current: completedCount,
      target: total,
    };
  });

  const allUnlocked = [
    ...paths.filter((p) => p.unlocked),
    ...modules.filter((m) => m.unlocked),
    ...badges.filter((b) => b.unlocked),
  ];
  return { badges, modules, paths, allUnlocked };
}

export function loadCelebratedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(CELEBRATED_MILESTONES_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function saveCelebratedIds(ids: Set<string>): void {
  try {
    localStorage.setItem(CELEBRATED_MILESTONES_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore storage errors
  }
}
