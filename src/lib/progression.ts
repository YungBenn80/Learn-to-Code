import { COURSE_MAP, COURSES, PATHS } from '../data/curriculumMeta';
import { ALL_LESSONS, LESSON_MAP, LESSONS_BY_COURSE } from '../data/lessons';
import { SECURITY_CHALLENGES, type ThreatCategory } from '../data/securityQuizData';
import type { CourseId, LearningPath, Lesson, TabId } from '../types/course';
import type { SecurityAuditStats } from '../components/SecurityAuditModule';

export interface UnlockState {
  unlocked: boolean;
  reason?: string;
  progressLabel?: string;
  actionLabel?: string;
  actionLessonId?: string;
  actionTab?: TabId;
}

export type SecurityStageGateId =
  | 'audit'
  | 'zerotrust'
  | 'redis-tokens'
  | 'webhook'
  | 'ddos'
  | 'simulation';

/**
 * Sequential Track Dependency Graph
 * Designed so beginners never face all 10 tracks and 121 lessons at once:
 * Tier 1: Python (Day 1) -> HTML & CSS, Dev Tools (after 3 Python lessons)
 * Tier 2: JavaScript (after 2 HTML/CSS lessons) -> React & Mobile path (after 3 JS lessons)
 * Tier 3: Backend & APIs (after JS Fetch or 5 JS lessons), Mobile (after 3 React lessons)
 * Tier 4: AI Skills (5+ lessons), Bug Hunt (6+ lessons), Projects (6+ lessons)
 */
export const TRACK_SEQUENCE_ORDER: CourseId[] = [
  'python',
  'web',
  'devtools',
  'js',
  'react',
  'backend',
  'mobile',
  'ai',
  'bughunt',
  'projects',
];

function firstIncomplete(ids: string[], doneSet: Set<string>): string | undefined {
  return ids.find((id) => LESSON_MAP[id] && !doneSet.has(id));
}

function countDoneInCourse(courseId: CourseId, doneSet: Set<string>): number {
  return (LESSONS_BY_COURSE[courseId] || []).filter((l) => doneSet.has(l.id)).length;
}

function firstIncompleteInCourse(courseId: CourseId, doneSet: Set<string>): string | undefined {
  const list = LESSONS_BY_COURSE[courseId] || [];
  return (list.find((l) => !doneSet.has(l.id)) || list[0])?.id;
}

export function getTrackUnlockState(
  courseId: CourseId,
  doneSet: Set<string>,
  guidedMode: boolean
): UnlockState {
  if (!guidedMode) return { unlocked: true };

  // Any track where the learner already completed a lesson stays unlocked
  if (countDoneInCourse(courseId, doneSet) > 0) {
    return { unlocked: true };
  }

  const pyDone = countDoneInCourse('python', doneSet);
  const webDone = countDoneInCourse('web', doneSet);
  const jsDone = countDoneInCourse('js', doneSet);
  const reactDone = countDoneInCourse('react', doneSet);
  const totalDone = doneSet.size;

  switch (courseId) {
    case 'python':
      return { unlocked: true };

    case 'web': {
      if (pyDone >= 3) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Complete your first 3 Python lessons to build core code syntax before HTML & CSS.',
        progressLabel: `${pyDone}/3 Python lessons`,
        actionLabel: 'Continue Python',
        actionLessonId: firstIncompleteInCourse('python', doneSet),
        actionTab: 'python',
      };
    }

    case 'devtools': {
      if (pyDone >= 3) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Complete 3 Python lessons first so terminal commands and Git diffs feel familiar.',
        progressLabel: `${pyDone}/3 Python lessons`,
        actionLabel: 'Continue Python',
        actionLessonId: firstIncompleteInCourse('python', doneSet),
        actionTab: 'python',
      };
    }

    case 'js': {
      if (webDone >= 2) return { unlocked: true };
      const prereq = pyDone < 3 ? firstIncompleteInCourse('python', doneSet) : firstIncompleteInCourse('web', doneSet);
      return {
        unlocked: false,
        reason: 'Finish the first 2 HTML & CSS lessons before bringing pages to life with JavaScript.',
        progressLabel: `${webDone}/2 HTML & CSS lessons`,
        actionLabel: pyDone < 3 ? 'Finish Python basics first' : 'Continue HTML & CSS',
        actionLessonId: prereq,
        actionTab: pyDone < 3 ? 'python' : 'web',
      };
    }

    case 'react': {
      if (jsDone >= 3) return { unlocked: true };
      const nextStep =
        pyDone < 3
          ? firstIncompleteInCourse('python', doneSet)
          : webDone < 2
            ? firstIncompleteInCourse('web', doneSet)
            : firstIncompleteInCourse('js', doneSet);
      return {
        unlocked: false,
        reason: 'Complete 3 JavaScript lessons (basics, functions, loops) before starting React components.',
        progressLabel: `${jsDone}/3 JavaScript lessons`,
        actionLabel: 'Continue prerequisite',
        actionLessonId: nextStep,
        actionTab: jsDone > 0 || webDone >= 2 ? 'js' : webDone > 0 || pyDone >= 3 ? 'web' : 'python',
      };
    }

    case 'backend': {
      if (doneSet.has('j9') || jsDone >= 5 || reactDone >= 3) return { unlocked: true };
      const nextStep =
        pyDone < 3
          ? firstIncompleteInCourse('python', doneSet)
          : webDone < 2
            ? firstIncompleteInCourse('web', doneSet)
            : firstIncompleteInCourse('js', doneSet);
      return {
        unlocked: false,
        reason: 'Complete 5 JavaScript lessons (or “fetch and JSON”) before building servers & APIs.',
        progressLabel: `${Math.min(jsDone, 5)}/5 JavaScript lessons`,
        actionLabel: 'Continue JavaScript',
        actionLessonId: nextStep,
        actionTab: webDone >= 2 ? 'js' : pyDone >= 3 ? 'web' : 'python',
      };
    }

    case 'mobile': {
      if (reactDone >= 3) return { unlocked: true };
      const nextStep =
        jsDone >= 3
          ? firstIncompleteInCourse('react', doneSet)
          : webDone >= 2
            ? firstIncompleteInCourse('js', doneSet)
            : pyDone >= 3
              ? firstIncompleteInCourse('web', doneSet)
              : firstIncompleteInCourse('python', doneSet);
      return {
        unlocked: false,
        reason: 'Complete 3 React lessons first — React Native mobile apps build directly on React state & props.',
        progressLabel: `${reactDone}/3 React lessons`,
        actionLabel: jsDone >= 3 ? 'Continue React' : 'Build web prerequisites',
        actionLessonId: nextStep,
        actionTab: jsDone >= 3 ? 'react' : webDone >= 2 ? 'js' : 'python',
      };
    }

    case 'ai': {
      if (totalDone >= 5) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Complete 5 coding lessons first so you can read and verify AI-generated code confidently.',
        progressLabel: `${totalDone}/5 lessons completed`,
        actionLabel: 'Continue foundations',
        actionLessonId: firstIncompleteInCourse('python', doneSet),
        actionTab: 'python',
      };
    }

    case 'bughunt': {
      if (totalDone >= 6) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Complete 6 lessons (1 full module) to build the instincts needed for real Bug Hunts.',
        progressLabel: `${totalDone}/6 lessons completed`,
        actionLabel: 'Finish Module 1',
        actionLessonId: firstIncompleteInCourse('python', doneSet),
        actionTab: 'python',
      };
    }

    case 'projects': {
      if (totalDone >= 6) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Finish your first 6-lesson module before combining skills into guided starter projects.',
        progressLabel: `${totalDone}/6 lessons completed`,
        actionLabel: 'Finish Module 1',
        actionLessonId: firstIncompleteInCourse('python', doneSet),
        actionTab: 'python',
      };
    }
  }
}

export function getPathUnlockState(
  path: LearningPath,
  doneSet: Set<string>,
  guidedMode: boolean
): UnlockState {
  if (!guidedMode) return { unlocked: true };

  // If the user has already started a path, never lock it out
  const validIds = path.lessonIds.filter((id) => Boolean(LESSON_MAP[id]));
  const doneInPath = validIds.filter((id) => doneSet.has(id)).length;
  if (doneInPath > 0) return { unlocked: true };

  const pyDone = countDoneInCourse('python', doneSet);
  const jsDone = countDoneInCourse('js', doneSet);
  const totalDone = doneSet.size;

  switch (path.id) {
    case 'ai-supervisor':
    case 'python-foundations':
      return { unlocked: true };

    case 'web-builder':
      if (pyDone >= 3) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Complete 3 Python foundation lessons to unlock the Web App Builder path.',
        progressLabel: `${pyDone}/3 Python lessons`,
        actionLabel: 'Start Python foundations',
        actionLessonId: firstIncompleteInCourse('python', doneSet),
        actionTab: 'python',
      };

    case 'mobile-builder':
      if (jsDone >= 3) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Complete 3 JavaScript lessons to unlock the Mobile App Builder path.',
        progressLabel: `${jsDone}/3 JavaScript lessons`,
        actionLabel: 'Build JS basics first',
        actionLessonId: pyDone < 3 ? firstIncompleteInCourse('python', doneSet) : firstIncompleteInCourse('js', doneSet),
        actionTab: pyDone < 3 ? 'python' : 'js',
      };

    case 'ai-dev':
      if (totalDone >= 6) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Complete 6 beginner lessons first — this fast track assumes basic code reading fluency.',
        progressLabel: `${totalDone}/6 lessons`,
        actionLabel: 'Continue starter lessons',
        actionLessonId: firstIncompleteInCourse('python', doneSet),
        actionTab: 'python',
      };

    default:
      return { unlocked: true };
  }
}

/**
 * Checks whether a specific lesson is unlocked in sequential order.
 * A lesson is unlocked if ANY of these is true:
 * 1. Guided Sequence Lock is OFF (Free Explore mode)
 * 2. The lesson is already completed (always reviewable!)
 * 3. Its track is unlocked AND (it is the 1st lesson in the track OR the previous lesson in the track is completed)
 * 4. It is the current active next lesson in an unlocked Learning Path
 */
export function getLessonUnlockState(
  lessonId: string,
  doneSet: Set<string>,
  guidedMode: boolean
): UnlockState {
  const lesson = LESSON_MAP[lessonId];
  if (!lesson) return { unlocked: false, reason: 'Lesson not found.' };
  if (!guidedMode) return { unlocked: true };
  if (doneSet.has(lessonId)) return { unlocked: true };

  // Check if this lesson is the immediate next step of an unlocked Learning Path
  for (const path of PATHS) {
    const pathUnlock = getPathUnlockState(path, doneSet, guidedMode);
    if (!pathUnlock.unlocked) continue;
    const nextInPath = firstIncomplete(path.lessonIds, doneSet);
    if (nextInPath === lessonId) {
      return { unlocked: true };
    }
  }

  // Otherwise enforce track prerequisite + sequential lesson order inside the track
  const trackState = getTrackUnlockState(lesson.course, doneSet, guidedMode);
  if (!trackState.unlocked) {
    return trackState;
  }

  const courseLessons = LESSONS_BY_COURSE[lesson.course] || [];
  const idx = courseLessons.findIndex((l) => l.id === lessonId);
  if (idx <= 0) {
    return { unlocked: true };
  }

  const prevLesson = courseLessons[idx - 1];
  if (doneSet.has(prevLesson.id)) {
    return { unlocked: true };
  }

  const nextAvailableInTrack = courseLessons.find((l) => !doneSet.has(l.id)) || courseLessons[0];
  return {
    unlocked: false,
    reason: `Complete “${prevLesson.title}” first to unlock this lesson.`,
    progressLabel: `Step ${idx + 1} of ${courseLessons.length} in ${COURSE_MAP[lesson.course].shortName}`,
    actionLabel: `Open ${nextAvailableInTrack.title}`,
    actionLessonId: nextAvailableInTrack.id,
    actionTab: lesson.course,
  };
}

export function getTabUnlockState(
  tab: TabId,
  doneSet: Set<string>,
  guidedMode: boolean
): UnlockState {
  if (!guidedMode) return { unlocked: true };
  if (tab === 'paths') return { unlocked: true };

  if (tab === 'sandbox') {
    if (doneSet.size >= 1) return { unlocked: true };
    return {
      unlocked: false,
      reason: 'Finish your very first 3-minute lesson (“Your first program”) to unlock the open Code Sandbox.',
      progressLabel: `${doneSet.size}/1 lesson`,
      actionLabel: 'Start Lesson 01',
      actionLessonId: 'l1',
      actionTab: 'python',
    };
  }

  if (tab === 'review') {
    if (doneSet.size >= 2) return { unlocked: true };
    return {
      unlocked: false,
      reason: 'Complete at least 2 lessons so Review Mode has concepts to reinforce with you.',
      progressLabel: `${doneSet.size}/2 lessons`,
      actionLabel: 'Continue starter lessons',
      actionLessonId: firstIncompleteInCourse('python', doneSet),
      actionTab: 'python',
    };
  }

  if (tab === 'security') {
    if (doneSet.size >= 8 || doneSet.has('b9') || doneSet.has('a4')) {
      return { unlocked: true };
    }
    const nextSuggested = getRecommendedNextLesson(doneSet);
    return {
      unlocked: false,
      reason:
        'Build your coding foundation first (complete 8 lessons, or reach Passwords & Auth / Security Basics) to unlock the hands-on Security Audit Lab.',
      progressLabel: `${doneSet.size}/8 lessons`,
      actionLabel: `Continue: ${nextSuggested.title}`,
      actionLessonId: nextSuggested.id,
      actionTab: nextSuggested.course,
    };
  }

  return getTrackUnlockState(tab as CourseId, doneSet, guidedMode);
}

/**
 * Backend REST & Mock API Playground gate:
 * Unlocks after understanding how HTTP & routes work (b1 + either b3 or b5).
 */
export function getApiPlaygroundUnlockState(
  doneSet: Set<string>,
  guidedMode: boolean
): UnlockState {
  if (!guidedMode) return { unlocked: true };

  const hasHttp = doneSet.has('b1');
  const hasRoutesOrRest = doneSet.has('b3') || doneSet.has('b5');
  if (hasHttp && hasRoutesOrRest) return { unlocked: true };

  const backendTrack = getTrackUnlockState('backend', doneSet, guidedMode);
  if (!backendTrack.unlocked) return backendTrack;

  const nextLessonId = !hasHttp ? 'b1' : 'b3';
  const nextLesson = LESSON_MAP[nextLessonId];
  const doneCount = (hasHttp ? 1 : 0) + (hasRoutesOrRest ? 1 : 0);

  return {
    unlocked: false,
    reason:
      'Complete “How the web talks” and “Routes: GET and POST” first so HTTP methods, JSON payloads, and status codes make immediate sense.',
    progressLabel: `${doneCount}/2 backend starter lessons`,
    actionLabel: nextLesson ? `Start ${nextLesson.title}` : 'Start Backend Lesson 1',
    actionLessonId: nextLessonId,
    actionTab: 'backend',
  };
}

/**
 * Security Audit internal sequential lock chain:
 * Step 1: Threat Audit Quiz (XSS -> CSRF -> SQLi -> Redis Tokens)
 * Step 2: API Gateway & Zero Trust Auth (after 3 threats mitigated)
 * Step 3: Rate Limiting & Bot Mitigation with Redis Tokens (after Zero Trust completed OR 5 threats)
 * Step 4: Webhook HMAC SHA-256 Lab (after Redis Token Lab OR 8 threats)
 * Step 5: DDoS Defense & Nginx/WAF Sim (after Webhook Lab OR 10 threats)
 * Step 6: Live API Zero-Day Incident Response (after DDoS wave cleared OR 2+ labs mastered)
 */
export function getSecurityStageUnlockState(
  stage: SecurityStageGateId,
  stats: SecurityAuditStats,
  guidedMode: boolean
): UnlockState {
  if (!guidedMode) return { unlocked: true };

  const clearedCount = stats.clearedIds.length;
  const labsDone =
    (stats.zeroTrustCompleted ? 1 : 0) +
    (stats.redisLabCompleted ? 1 : 0) +
    (stats.webhookLabCompleted ? 1 : 0) +
    (stats.ddosClearedIds.length > 0 ? 1 : 0);

  switch (stage) {
    case 'audit':
      return { unlocked: true };

    case 'zerotrust':
      if (stats.zeroTrustCompleted || clearedCount >= 3) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Mitigate 3 threats in the Security Threat Audit Quiz first to unlock API Gateway & Zero Trust Auth.',
        progressLabel: `${clearedCount}/3 threats mitigated`,
        actionLabel: 'Start Threat Audit',
      };

    case 'redis-tokens':
      if (stats.redisLabCompleted || stats.zeroTrustCompleted || clearedCount >= 5) {
        return { unlocked: true };
      }
      return {
        unlocked: false,
        reason: 'Complete the API Gateway & Zero Trust Lab (or mitigate 5 quiz threats) to unlock Redis Token Bucket & Bot Mitigation.',
        progressLabel: stats.zeroTrustCompleted ? 'Unlocked' : `${clearedCount}/5 threats or Zero Trust Lab`,
        actionLabel: clearedCount >= 3 ? 'Open Zero Trust Lab' : 'Continue Threat Audit',
      };

    case 'webhook':
      if (stats.webhookLabCompleted || stats.redisLabCompleted || clearedCount >= 8) {
        return { unlocked: true };
      }
      return {
        unlocked: false,
        reason: 'Complete the Redis Token Bucket Lab (or mitigate 8 quiz threats) to unlock Webhook HMAC SHA-256 Verification.',
        progressLabel: `${clearedCount}/8 threats or Redis Lab`,
        actionLabel: 'Open Redis Token Lab',
      };

    case 'ddos':
      if (stats.ddosClearedIds.length > 0 || stats.webhookLabCompleted || clearedCount >= 10) {
        return { unlocked: true };
      }
      return {
        unlocked: false,
        reason: 'Complete Webhook HMAC Verification (or mitigate 10 quiz threats) to unlock Edge DDoS & WAF Defense.',
        progressLabel: `${clearedCount}/10 threats or Webhook Lab`,
        actionLabel: 'Open Webhook Lab',
      };

    case 'simulation':
      if (stats.zeroDayClearedIds.length > 0 || stats.ddosClearedIds.length > 0 || labsDone >= 2) {
        return { unlocked: true };
      }
      return {
        unlocked: false,
        reason: 'Master at least 2 Security Labs (or clear a DDoS Defense wave) before taking on the Live API Zero-Day capstone.',
        progressLabel: `${labsDone}/2 security labs completed`,
        actionLabel: 'Continue earlier security labs',
      };
  }
}

/**
 * Sequential Threat Category Unlock inside Security Audit Quiz:
 * 1. XSS (unlocked first)
 * 2. CSRF (unlocks after 2 XSS cleared)
 * 3. SQLi (unlocks after 2 CSRF cleared)
 * 4. Redis Tokens (unlocks after 2 SQLi cleared)
 */
export function getThreatCategoryUnlockState(
  category: ThreatCategory,
  clearedIds: string[],
  guidedMode: boolean
): UnlockState {
  if (!guidedMode) return { unlocked: true };
  const clearedSet = new Set(clearedIds);
  const countIn = (cat: ThreatCategory) =>
    SECURITY_CHALLENGES.filter((c) => c.category === cat && clearedSet.has(c.id)).length;

  // Already cleared something in this category -> keep open
  if (countIn(category) > 0) return { unlocked: true };

  switch (category) {
    case 'xss':
      return { unlocked: true };
    case 'csrf': {
      const xssDone = countIn('xss');
      if (xssDone >= 2) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Clear 2 XSS challenges first to unlock Cross-Site Request Forgery (CSRF).',
        progressLabel: `${xssDone}/2 XSS cleared`,
      };
    }
    case 'sqli': {
      const csrfDone = countIn('csrf');
      if (csrfDone >= 2) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Clear 2 CSRF challenges first to unlock SQL Injection (SQLi) defense.',
        progressLabel: `${csrfDone}/2 CSRF cleared`,
      };
    }
    case 'ratelimit': {
      const sqliDone = countIn('sqli');
      if (sqliDone >= 2) return { unlocked: true };
      return {
        unlocked: false,
        reason: 'Clear 2 SQLi challenges first to unlock Redis Token Rate Limiting quizzes.',
        progressLabel: `${sqliDone}/2 SQLi cleared`,
      };
    }
  }
}

/** Returns the single calmest next lesson along the beginner flagship route */
export function getRecommendedNextLesson(doneSet: Set<string>): Lesson {
  const flagship = PATHS[0];
  if (flagship) {
    const nextId = flagship.lessonIds.find((id) => LESSON_MAP[id] && !doneSet.has(id));
    if (nextId && LESSON_MAP[nextId]) return LESSON_MAP[nextId];
  }
  return ALL_LESSONS.find((l) => !doneSet.has(l.id)) || ALL_LESSONS[0];
}

export function getUnlockedTrackCount(doneSet: Set<string>, guidedMode: boolean): number {
  return COURSES.filter((c) => getTrackUnlockState(c.id, doneSet, guidedMode).unlocked).length;
}
