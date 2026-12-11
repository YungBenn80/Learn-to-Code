export const HABIT_LOG_STORAGE_KEY = 'learn_to_code_habit_log_v1';
export const HABIT_LOG_EVENT = 'learn-to-code-habit-updated';

export interface DailyHabitState {
  /** Local calendar date (YYYY-MM-DD) -> number of coding sessions/actions logged */
  activeDates: Record<string, number>;
  dailyGoal: number;
  longestStreak: number;
  learnerName: string;
}

const DEFAULT_HABIT_STATE: DailyHabitState = {
  activeDates: {},
  dailyGoal: 1,
  longestStreak: 0,
  learnerName: '',
};

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPastDateKeys(days: number, anchor: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - i);
    keys.push(toLocalDateKey(dt));
  }
  return keys;
}

export function computeCurrentDayStreak(activeDates: Record<string, number>, anchor: Date = new Date()): number {
  const todayKey = toLocalDateKey(anchor);
  const yesterday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterday);

  // Start counting from today if active today, else from yesterday so streak stays alive until end of today
  let offset = 0;
  if ((activeDates[todayKey] ?? 0) > 0) {
    offset = 0;
  } else if ((activeDates[yesterdayKey] ?? 0) > 0) {
    offset = 1;
  } else {
    return 0;
  }

  let streak = 0;
  for (let i = offset; i < 365; i++) {
    const dt = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - i);
    const key = toLocalDateKey(dt);
    if ((activeDates[key] ?? 0) > 0) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export function computeLongestStreak(activeDates: Record<string, number>, previousLongest = 0): number {
  const keys = Object.keys(activeDates)
    .filter((k) => (activeDates[k] ?? 0) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort();
  if (keys.length === 0) return previousLongest;

  let best = previousLongest;
  let run = 1;
  for (let i = 1; i < keys.length; i++) {
    const prev = new Date(`${keys[i - 1]}T00:00:00`);
    const curr = new Date(`${keys[i]}T00:00:00`);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / (24 * 60 * 60 * 1000));
    if (diffDays === 1) {
      run += 1;
    } else if (diffDays > 1) {
      run = 1;
    }
    if (run > best) best = run;
  }
  return Math.max(best, run);
}

export function loadDailyHabitState(): DailyHabitState {
  try {
    const raw = localStorage.getItem(HABIT_LOG_STORAGE_KEY);
    if (!raw) return DEFAULT_HABIT_STATE;
    const parsed = JSON.parse(raw) as Partial<DailyHabitState>;
    const cleanDates: Record<string, number> = {};
    if (parsed.activeDates && typeof parsed.activeDates === 'object') {
      for (const [k, v] of Object.entries(parsed.activeDates)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
          cleanDates[k] = Math.min(99, Math.floor(v));
        }
      }
    }
    const dailyGoal =
      typeof parsed.dailyGoal === 'number' && parsed.dailyGoal >= 1 && parsed.dailyGoal <= 5
        ? Math.floor(parsed.dailyGoal)
        : 1;
    const longestStreak = computeLongestStreak(
      cleanDates,
      typeof parsed.longestStreak === 'number' ? Math.max(0, Math.floor(parsed.longestStreak)) : 0
    );
    const learnerName = typeof parsed.learnerName === 'string' ? parsed.learnerName.slice(0, 80) : '';
    return {
      activeDates: cleanDates,
      dailyGoal,
      longestStreak,
      learnerName,
    };
  } catch {
    return DEFAULT_HABIT_STATE;
  }
}

export function saveDailyHabitState(state: DailyHabitState): void {
  try {
    localStorage.setItem(HABIT_LOG_STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event(HABIT_LOG_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function recordDailyCodingActivity(date: Date = new Date()): DailyHabitState {
  const current = loadDailyHabitState();
  const key = toLocalDateKey(date);
  const nextDates = {
    ...current.activeDates,
    [key]: Math.min(99, (current.activeDates[key] ?? 0) + 1),
  };
  const nextLongest = computeLongestStreak(nextDates, current.longestStreak);
  const next: DailyHabitState = {
    ...current,
    activeDates: nextDates,
    longestStreak: nextLongest,
  };
  saveDailyHabitState(next);
  return next;
}

export function setDailyHabitGoal(goal: number): DailyHabitState {
  const current = loadDailyHabitState();
  const next: DailyHabitState = {
    ...current,
    dailyGoal: Math.max(1, Math.min(5, Math.floor(goal))),
  };
  saveDailyHabitState(next);
  return next;
}

export function savePreferredLearnerName(name: string): DailyHabitState {
  const current = loadDailyHabitState();
  const next: DailyHabitState = {
    ...current,
    learnerName: name.slice(0, 80),
  };
  saveDailyHabitState(next);
  return next;
}

export interface HabitStreakSummary {
  currentDayStreak: number;
  longestStreak: number;
  todayCount: number;
  todayGoalMet: boolean;
  activeDaysLast30: number;
  sevenDayUnlocked: boolean;
  thirtyDayUnlocked: boolean;
}

export function getHabitStreakSummary(state: DailyHabitState, fallbackLessonStreak = 0): HabitStreakSummary {
  const todayKey = toLocalDateKey();
  const todayCount = state.activeDates[todayKey] ?? 0;
  const calendarStreak = computeCurrentDayStreak(state.activeDates);
  const effectiveCurrent = Math.max(calendarStreak, todayCount > 0 ? 1 : 0);
  const effectiveBest = Math.max(state.longestStreak, effectiveCurrent, fallbackLessonStreak >= 7 ? 0 : 0);
  const last30 = getPastDateKeys(30);
  const activeDaysLast30 = last30.filter((k) => (state.activeDates[k] ?? 0) > 0).length;

  return {
    currentDayStreak: effectiveCurrent,
    longestStreak: effectiveBest,
    todayCount,
    todayGoalMet: todayCount >= state.dailyGoal,
    activeDaysLast30,
    sevenDayUnlocked: effectiveCurrent >= 7 || effectiveBest >= 7,
    thirtyDayUnlocked: effectiveCurrent >= 30 || effectiveBest >= 30,
  };
}
