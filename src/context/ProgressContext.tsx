import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { DEFAULT_SANDBOX } from '../data/curriculumMeta';
import { ALL_LESSONS } from '../data/lessons';
import { auth, db, handleFirestoreError, OperationType, signInWithGoogle, signOutUser } from '../lib/firebase';
import { recordDailyCodingActivity } from '../lib/habitTracker';
import type { LessonProgressRecord, StepAnswer, UserProgressState } from '../types/course';

const STORAGE_KEY = 'learn_to_code_progress_v1';
const STREAK_WINDOW_MS = 24 * 60 * 60 * 1000;

export type SyncStatus = 'guest' | 'syncing' | 'synced' | 'error';

const VALID_LESSON_IDS = new Set(ALL_LESSONS.map((l) => l.id));

function createInitialState(): UserProgressState {
  return {
    done: [],
    bookmarks: [],
    streak: 0,
    lastAt: 0,
    lastLessonId: '',
    introOpen: {},
    sandboxPy: DEFAULT_SANDBOX.py,
    sandboxJs: DEFAULT_SANDBOX.js,
    sandboxHtml: DEFAULT_SANDBOX.html,
    easterEggClicks: 0,
    easterEggUnlocked: false,
    lessons: {},
  };
}

function applyStreakWindow(state: UserProgressState): UserProgressState {
  if (state.streak > 0 && state.lastAt > 0 && Date.now() - state.lastAt > STREAK_WINDOW_MS) {
    return { ...state, streak: 0 };
  }
  return state;
}

function loadLocalState(): UserProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<UserProgressState>;
    const merged: UserProgressState = {
      ...createInitialState(),
      ...parsed,
      done: Array.isArray(parsed.done) ? parsed.done.filter((id) => VALID_LESSON_IDS.has(id)) : [],
      bookmarks: Array.isArray(parsed.bookmarks)
        ? Array.from(new Set(parsed.bookmarks.filter((id) => VALID_LESSON_IDS.has(id)))).slice(0, 150)
        : [],
      introOpen: parsed.introOpen && typeof parsed.introOpen === 'object' ? parsed.introOpen : {},
      lessons: parsed.lessons && typeof parsed.lessons === 'object' ? parsed.lessons : {},
    };
    return applyStreakWindow(merged);
  } catch {
    return createInitialState();
  }
}

function saveLocalState(state: UserProgressState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in restricted browsing modes
  }
}

function clampString(val: string, maxLen: number): string {
  return val.length > maxLen ? val.slice(0, maxLen) : val;
}

function sanitizeAnswers(answers: Record<string, StepAnswer>): Record<string, StepAnswer> {
  const out: Record<string, StepAnswer> = {};
  const entries = Object.entries(answers).slice(0, 50);
  for (const [k, v] of entries) {
    const clean: StepAnswer = { ok: Boolean(v.ok) };
    if (typeof v.code === 'string') clean.code = clampString(v.code, 4000);
    if (typeof v.value === 'string') clean.value = clampString(v.value, 500);
    if (typeof v.skipped === 'boolean') clean.skipped = v.skipped;
    out[k] = clean;
  }
  return out;
}

function sanitizeIntroOpen(introOpen: Record<string, boolean>): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(introOpen).slice(0, 20)) {
    out[k] = Boolean(v);
  }
  return out;
}

interface ProgressContextValue {
  progress: UserProgressState;
  user: User | null;
  authReady: boolean;
  syncStatus: SyncStatus;
  syncMessage: string;
  reduceMotion: boolean;
  setReduceMotion: (v: boolean) => void;
  guidedMode: boolean;
  setGuidedMode: (v: boolean) => void;
  theme: 'light' | 'dark';
  setTheme: (t: 'light' | 'dark') => void;
  toggleTheme: () => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  openLessonRecord: (lessonId: string) => void;
  saveStepProgress: (lessonId: string, stepIndex: number, stepAnswer?: StepAnswer) => void;
  completeLesson: (lessonId: string) => void;
  resetLesson: (lessonId: string, keepDone?: boolean) => void;
  uncompleteLesson: (lessonId: string) => void;
  toggleBookmark: (lessonId: string) => void;
  toggleIntro: (tabId: string) => void;
  setSandboxCode: (lang: 'py' | 'js' | 'html', code: string) => void;
  triggerEasterEggClick: () => { clicks: number; newlyUnlocked: boolean };
  resetAllProgress: () => Promise<void>;
}

const ProgressContext = createContext<ProgressContextValue | null>(null);

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [progress, setProgress] = useState<UserProgressState>(() => loadLocalState());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('guest');
  const [syncMessage, setSyncMessage] = useState('');
  const [reduceMotion, setReduceMotionState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('learn_to_code_reduce_motion') === 'true';
    } catch {
      return false;
    }
  });
  const [guidedMode, setGuidedModeState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('learn_to_code_guided_mode_v1');
      if (saved === 'false') return false;
      return true;
    } catch {
      return true;
    }
  });
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('learn_to_code_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch {
      // ignore
    }
    return 'light';
  });

  const progressRef = useRef(progress);
  progressRef.current = progress;
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const profileExistsRef = useRef(false);
  const createdLessonDocsRef = useRef<Set<string>>(new Set());
  const sandboxTimerRef = useRef<number | null>(null);
  const stepTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduceMotion);
  }, [reduceMotion]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const setReduceMotion = useCallback((v: boolean) => {
    setReduceMotionState(v);
    try {
      localStorage.setItem('learn_to_code_reduce_motion', String(v));
    } catch {
      // ignore
    }
  }, []);

  const setGuidedMode = useCallback((v: boolean) => {
    setGuidedModeState(v);
    try {
      localStorage.setItem('learn_to_code_guided_mode_v1', String(v));
    } catch {
      // ignore
    }
  }, []);

  const setTheme = useCallback((next: 'light' | 'dark') => {
    setThemeState(next);
    try {
      localStorage.setItem('learn_to_code_theme', next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('learn_to_code_theme', next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Re-check 24h rolling streak periodically while app is open
  useEffect(() => {
    const id = window.setInterval(() => {
      setProgress((prev) => {
        const checked = applyStreakWindow(prev);
        if (checked !== prev) saveLocalState(checked);
        return checked;
      });
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const ensureProfileDoc = useCallback(async (uid: string, state: UserProgressState) => {
    const ref = doc(db, 'users', uid);
    const payload = {
      ownerId: uid,
      done: state.done.slice(0, 150),
      bookmarks: state.bookmarks.slice(0, 150),
      streak: Math.max(0, Math.min(10000, Math.floor(state.streak))),
      lastAt: Math.max(0, Number(state.lastAt) || 0),
      lastLessonId: clampString(state.lastLessonId || '', 32),
      introOpen: sanitizeIntroOpen(state.introOpen),
      sandboxPy: clampString(state.sandboxPy, 10000),
      sandboxJs: clampString(state.sandboxJs, 10000),
      sandboxHtml: clampString(state.sandboxHtml, 10000),
      easterEggClicks: Math.max(0, Math.min(10000, Math.floor(state.easterEggClicks))),
      easterEggUnlocked: Boolean(state.easterEggUnlocked),
    };

    try {
      if (!profileExistsRef.current) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        profileExistsRef.current = true;
      } else {
        await updateDoc(ref, {
          done: payload.done,
          bookmarks: payload.bookmarks,
          streak: payload.streak,
          lastAt: payload.lastAt,
          lastLessonId: payload.lastLessonId,
          introOpen: payload.introOpen,
          sandboxPy: payload.sandboxPy,
          sandboxJs: payload.sandboxJs,
          sandboxHtml: payload.sandboxHtml,
          easterEggClicks: payload.easterEggClicks,
          easterEggUnlocked: payload.easterEggUnlocked,
          updatedAt: serverTimestamp(),
        });
      }
      setSyncStatus('synced');
      setSyncMessage('');
    } catch (err) {
      setSyncStatus('error');
      setSyncMessage('Cloud sync failed. Your progress is still saved locally.');
      handleFirestoreError(err, profileExistsRef.current ? OperationType.UPDATE : OperationType.CREATE, `users/${uid}`);
    }
  }, []);

  const syncProfileAction = useCallback(
    async (actionFields: Record<string, unknown>) => {
      const u = userRef.current;
      if (!u) return;
      if (!profileExistsRef.current) {
        await ensureProfileDoc(u.uid, progressRef.current);
        return;
      }
      setSyncStatus('syncing');
      try {
        await updateDoc(doc(db, 'users', u.uid), {
          ...actionFields,
          updatedAt: serverTimestamp(),
        });
        setSyncStatus('synced');
        setSyncMessage('');
      } catch (err) {
        setSyncStatus('error');
        setSyncMessage('Cloud sync paused — saved locally.');
        handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
      }
    },
    [ensureProfileDoc],
  );

  const syncLessonDoc = useCallback(
    async (lessonId: string, record: LessonProgressRecord) => {
      const u = userRef.current;
      if (!u) return;
      if (!profileExistsRef.current) {
        await ensureProfileDoc(u.uid, progressRef.current);
      }
      const path = `users/${u.uid}/lessonProgress/${lessonId}`;
      const ref = doc(db, 'users', u.uid, 'lessonProgress', lessonId);
      const cleanAnswers = sanitizeAnswers(record.answers);
      const safeStep = Math.max(0, Math.min(50, Math.floor(record.stepIndex)));
      const exists = createdLessonDocsRef.current.has(lessonId);

      setSyncStatus('syncing');
      try {
        if (!exists) {
          await setDoc(ref, {
            ownerId: u.uid,
            lessonId,
            stepIndex: safeStep,
            answers: cleanAnswers,
            completed: Boolean(record.completed),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          createdLessonDocsRef.current.add(lessonId);
        } else {
          await updateDoc(ref, {
            stepIndex: safeStep,
            answers: cleanAnswers,
            completed: Boolean(record.completed),
            updatedAt: serverTimestamp(),
          });
        }
        setSyncStatus('synced');
        setSyncMessage('');
      } catch (err) {
        setSyncStatus('error');
        setSyncMessage('Lesson sync failed — saved locally.');
        handleFirestoreError(err, exists ? OperationType.UPDATE : OperationType.CREATE, path);
      }
    },
    [ensureProfileDoc],
  );

  // Subscribe to Firebase Auth and load/merge Firestore progress when signed in
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        profileExistsRef.current = false;
        createdLessonDocsRef.current = new Set();
        setSyncStatus('guest');
        setSyncMessage('');
        return;
      }

      setSyncStatus('syncing');
      const uid = nextUser.uid;
      try {
        const userDocRef = doc(db, 'users', uid);
        const snap = await getDoc(userDocRef);
        const local = applyStreakWindow(progressRef.current);

        if (!snap.exists()) {
          profileExistsRef.current = false;
          await ensureProfileDoc(uid, local);
          // Upload any existing local lesson progress docs
          for (const [lessonId, rec] of Object.entries(local.lessons)) {
            if (VALID_LESSON_IDS.has(lessonId)) {
              await syncLessonDoc(lessonId, rec);
            }
          }
          return;
        }

        profileExistsRef.current = true;
        const remote = snap.data();

        // Fetch per-lesson subcollection with strict owner filter + limit
        const lpQuery = query(
          collection(db, 'users', uid, 'lessonProgress'),
          where('ownerId', '==', uid),
          limit(150),
        );
        const lpSnap = await getDocs(lpQuery);
        const remoteLessons: Record<string, LessonProgressRecord> = {};
        const existingSet = new Set<string>();
        lpSnap.forEach((d) => {
          existingSet.add(d.id);
          const data = d.data();
          remoteLessons[d.id] = {
            stepIndex: typeof data.stepIndex === 'number' ? data.stepIndex : 0,
            answers: data.answers && typeof data.answers === 'object' ? data.answers : {},
            completed: Boolean(data.completed),
          };
        });
        createdLessonDocsRef.current = existingSet;

        // Local-first merge: local progress always takes priority over cloud on conflict,
        // while preserving any additional completed lessons or bookmarks stored in cloud.
        const remoteDone: string[] = Array.isArray(remote.done)
          ? remote.done.filter((id: unknown): id is string => typeof id === 'string' && VALID_LESSON_IDS.has(id))
          : [];
        const mergedDone = Array.from(new Set([...local.done, ...remoteDone]));

        const remoteBookmarks: string[] = Array.isArray(remote.bookmarks)
          ? remote.bookmarks.filter((id: unknown): id is string => typeof id === 'string' && VALID_LESSON_IDS.has(id))
          : [];
        const mergedBookmarks = Array.from(new Set([...local.bookmarks, ...remoteBookmarks])).slice(0, 150);

        const remoteLastAt = typeof remote.lastAt === 'number' ? remote.lastAt : 0;
        const remoteStreak = typeof remote.streak === 'number' ? remote.streak : 0;
        const useLocalStreak = local.lastAt >= remoteLastAt || local.streak >= remoteStreak;
        const mergedLastAt = Math.max(local.lastAt, remoteLastAt);
        const rawStreak = useLocalStreak ? local.streak : remoteStreak;

        const mergedLessons: Record<string, LessonProgressRecord> = { ...remoteLessons };
        const localLessonsToUpload: [string, LessonProgressRecord][] = [];
        for (const [lid, lrec] of Object.entries(local.lessons)) {
          if (!VALID_LESSON_IDS.has(lid)) continue;
          const rrec = remoteLessons[lid];
          if (!rrec) {
            mergedLessons[lid] = lrec;
            localLessonsToUpload.push([lid, lrec]);
          } else {
            // Local answers override cloud answers for the same step
            const combinedAnswers = { ...rrec.answers, ...lrec.answers };
            const combinedCompleted = lrec.completed || rrec.completed;
            const localHasSteps = Object.keys(lrec.answers).length > 0 || lrec.stepIndex > 0 || lrec.completed;
            const preferredStepIndex = localHasSteps ? lrec.stepIndex : Math.max(lrec.stepIndex, rrec.stepIndex);
            const mergedRec: LessonProgressRecord = {
              stepIndex: preferredStepIndex,
              answers: combinedAnswers,
              completed: combinedCompleted,
            };
            mergedLessons[lid] = mergedRec;
            const answersChanged = JSON.stringify(combinedAnswers) !== JSON.stringify(rrec.answers);
            if (
              answersChanged ||
              combinedCompleted !== rrec.completed ||
              preferredStepIndex !== rrec.stepIndex
            ) {
              localLessonsToUpload.push([lid, mergedRec]);
            }
          }
        }

        const pickSandbox = (localCode: string, remoteCode: unknown, fallbackDefault: string) => {
          if (localCode && localCode !== fallbackDefault) return localCode;
          if (typeof remoteCode === 'string' && remoteCode.trim()) return remoteCode;
          return localCode;
        };

        const mergedState = applyStreakWindow({
          done: mergedDone,
          bookmarks: mergedBookmarks,
          streak: rawStreak,
          lastAt: mergedLastAt,
          lastLessonId:
            local.lastLessonId || (typeof remote.lastLessonId === 'string' && remote.lastLessonId) || '',
          introOpen: {
            ...(remote.introOpen && typeof remote.introOpen === 'object' ? remote.introOpen : {}),
            ...local.introOpen,
          },
          sandboxPy: pickSandbox(local.sandboxPy, remote.sandboxPy, DEFAULT_SANDBOX.py),
          sandboxJs: pickSandbox(local.sandboxJs, remote.sandboxJs, DEFAULT_SANDBOX.js),
          sandboxHtml: pickSandbox(local.sandboxHtml, remote.sandboxHtml, DEFAULT_SANDBOX.html),
          easterEggClicks: Math.max(
            local.easterEggClicks,
            typeof remote.easterEggClicks === 'number' ? remote.easterEggClicks : 0,
          ),
          easterEggUnlocked: local.easterEggUnlocked || Boolean(remote.easterEggUnlocked),
          lessons: mergedLessons,
        });

        setProgress(mergedState);
        saveLocalState(mergedState);

        // Push local-prioritized state up to cloud whenever local has newer or extra progress
        const localDiffersFromRemote =
          mergedDone.length > remoteDone.length ||
          mergedBookmarks.length > remoteBookmarks.length ||
          local.lastAt > remoteLastAt ||
          (Boolean(local.lastLessonId) && local.lastLessonId !== remote.lastLessonId) ||
          mergedState.sandboxPy !== remote.sandboxPy ||
          mergedState.sandboxJs !== remote.sandboxJs ||
          mergedState.sandboxHtml !== remote.sandboxHtml;

        if (localDiffersFromRemote) {
          await ensureProfileDoc(uid, mergedState);
        }
        for (const [lid, rec] of localLessonsToUpload) {
          await syncLessonDoc(lid, rec);
        }

        setSyncStatus('synced');
        setSyncMessage('');
      } catch (err) {
        setSyncStatus('error');
        setSyncMessage('Could not sync cloud progress; using local save.');
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    });

    return unsub;
  }, [ensureProfileDoc, syncLessonDoc]);

  const signIn = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const signOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const openLessonRecord = useCallback(
    (lessonId: string) => {
      setProgress((prev) => {
        if (prev.lastLessonId === lessonId) return prev;
        const next = { ...prev, lastLessonId: lessonId };
        saveLocalState(next);
        void syncProfileAction({
          done: next.done.slice(0, 150),
          streak: next.streak,
          lastAt: next.lastAt,
          lastLessonId: lessonId,
        });
        return next;
      });
    },
    [syncProfileAction],
  );

  const saveStepProgress = useCallback(
    (lessonId: string, stepIndex: number, stepAnswer?: StepAnswer) => {
      setProgress((prev) => {
        const existing = prev.lessons[lessonId] || {
          stepIndex: 0,
          answers: {},
          completed: prev.done.includes(lessonId),
        };
        const nextAnswers = stepAnswer
          ? { ...existing.answers, [String(stepIndex)]: stepAnswer }
          : existing.answers;
        const nextRecord: LessonProgressRecord = {
          stepIndex,
          answers: nextAnswers,
          completed: existing.completed || prev.done.includes(lessonId),
        };
        const next: UserProgressState = {
          ...prev,
          lastLessonId: lessonId,
          lessons: { ...prev.lessons, [lessonId]: nextRecord },
        };
        saveLocalState(next);

        // Debounce per-lesson Firestore sync (1000ms) to keep writes quota-friendly
        if (stepTimersRef.current[lessonId]) {
          window.clearTimeout(stepTimersRef.current[lessonId]);
        }
        stepTimersRef.current[lessonId] = window.setTimeout(() => {
          void syncLessonDoc(lessonId, nextRecord);
        }, 1000);

        return next;
      });
    },
    [syncLessonDoc],
  );

  const completeLesson = useCallback(
    (lessonId: string) => {
      setProgress((prev) => {
        const checked = applyStreakWindow(prev);
        const now = Date.now();
        const alreadyDone = checked.done.includes(lessonId);
        const nextDone = alreadyDone ? checked.done : [...checked.done, lessonId];
        // Rolling 24-hour streak: keep incrementing on new completions or first completion of a streak
        const withinWindow = checked.lastAt > 0 && now - checked.lastAt <= STREAK_WINDOW_MS;
        const nextStreak =
          checked.streak === 0 ? 1 : !alreadyDone ? checked.streak + 1 : withinWindow ? checked.streak : 1;

        const existingRec = checked.lessons[lessonId] || { stepIndex: 0, answers: {}, completed: true };
        const nextRec: LessonProgressRecord = { ...existingRec, completed: true };

        const next: UserProgressState = {
          ...checked,
          done: nextDone,
          streak: nextStreak,
          lastAt: now,
          lastLessonId: lessonId,
          lessons: { ...checked.lessons, [lessonId]: nextRec },
        };
        saveLocalState(next);

        if (stepTimersRef.current[lessonId]) {
          window.clearTimeout(stepTimersRef.current[lessonId]);
        }
        void syncProfileAction({
          done: nextDone.slice(0, 150),
          streak: nextStreak,
          lastAt: now,
          lastLessonId: lessonId,
        });
        void syncLessonDoc(lessonId, nextRec);

        return next;
      });
      recordDailyCodingActivity();
    },
    [syncLessonDoc, syncProfileAction],
  );

  const resetLesson = useCallback(
    (lessonId: string, keepDone = true) => {
      setProgress((prev) => {
        const isDone = keepDone && prev.done.includes(lessonId);
        const nextRec: LessonProgressRecord = {
          stepIndex: 0,
          answers: {},
          completed: isDone,
        };
        const nextDone = keepDone ? prev.done : prev.done.filter((id) => id !== lessonId);
        const next: UserProgressState = {
          ...prev,
          done: nextDone,
          lessons: { ...prev.lessons, [lessonId]: nextRec },
        };
        saveLocalState(next);
        void syncLessonDoc(lessonId, nextRec);
        if (!keepDone) {
          void syncProfileAction({
            done: nextDone.slice(0, 150),
            streak: next.streak,
            lastAt: next.lastAt,
            lastLessonId: next.lastLessonId,
          });
        }
        return next;
      });
    },
    [syncLessonDoc, syncProfileAction],
  );

  const uncompleteLesson = useCallback(
    (lessonId: string) => {
      resetLesson(lessonId, false);
    },
    [resetLesson],
  );

  const toggleBookmark = useCallback(
    (lessonId: string) => {
      if (!VALID_LESSON_IDS.has(lessonId)) return;
      setProgress((prev) => {
        const exists = prev.bookmarks.includes(lessonId);
        const nextBookmarks = exists
          ? prev.bookmarks.filter((id) => id !== lessonId)
          : [...prev.bookmarks, lessonId].slice(0, 150);
        const next: UserProgressState = { ...prev, bookmarks: nextBookmarks };
        saveLocalState(next);
        void syncProfileAction({ bookmarks: nextBookmarks });
        return next;
      });
    },
    [syncProfileAction],
  );

  const toggleIntro = useCallback(
    (tabId: string) => {
      setProgress((prev) => {
        const nextIntro = { ...prev.introOpen, [tabId]: !prev.introOpen[tabId] };
        const next = { ...prev, introOpen: nextIntro };
        saveLocalState(next);
        void syncProfileAction({ introOpen: sanitizeIntroOpen(nextIntro) });
        return next;
      });
    },
    [syncProfileAction],
  );

  const setSandboxCode = useCallback(
    (lang: 'py' | 'js' | 'html', code: string) => {
      const clamped = clampString(code, 10000);
      setProgress((prev) => {
        const key = lang === 'py' ? 'sandboxPy' : lang === 'js' ? 'sandboxJs' : 'sandboxHtml';
        const next = { ...prev, [key]: clamped };
        saveLocalState(next);

        if (sandboxTimerRef.current) window.clearTimeout(sandboxTimerRef.current);
        sandboxTimerRef.current = window.setTimeout(() => {
          void syncProfileAction({
            sandboxPy: clampString(progressRef.current.sandboxPy, 10000),
            sandboxJs: clampString(progressRef.current.sandboxJs, 10000),
            sandboxHtml: clampString(progressRef.current.sandboxHtml, 10000),
          });
        }, 1200);

        return next;
      });
    },
    [syncProfileAction],
  );

  const triggerEasterEggClick = useCallback(() => {
    const prev = progressRef.current;
    const clicks = prev.easterEggClicks + 1;
    const newlyUnlocked = !prev.easterEggUnlocked && clicks >= 5;
    const unlocked = prev.easterEggUnlocked || clicks >= 5;

    setProgress((p) => {
      const next = { ...p, easterEggClicks: clicks, easterEggUnlocked: unlocked };
      saveLocalState(next);
      return next;
    });

    void syncProfileAction({
      easterEggClicks: Math.min(10000, clicks),
      easterEggUnlocked: unlocked,
    });

    return { clicks, newlyUnlocked };
  }, [syncProfileAction]);

  const resetAllProgress = useCallback(async () => {
    const fresh = createInitialState();
    setProgress(fresh);
    saveLocalState(fresh);

    const u = userRef.current;
    if (u) {
      setSyncStatus('syncing');
      try {
        for (const lid of Array.from(createdLessonDocsRef.current)) {
          await deleteDoc(doc(db, 'users', u.uid, 'lessonProgress', lid));
        }
        createdLessonDocsRef.current = new Set();
        await ensureProfileDoc(u.uid, fresh);
      } catch (err) {
        setSyncStatus('error');
        handleFirestoreError(err, OperationType.DELETE, `users/${u.uid}/lessonProgress`);
      }
    }
  }, [ensureProfileDoc]);

  const value = useMemo<ProgressContextValue>(
    () => ({
      progress,
      user,
      authReady,
      syncStatus,
      syncMessage,
      reduceMotion,
      setReduceMotion,
      guidedMode,
      setGuidedMode,
      theme,
      setTheme,
      toggleTheme,
      signIn,
      signOut,
      openLessonRecord,
      saveStepProgress,
      completeLesson,
      resetLesson,
      uncompleteLesson,
      toggleBookmark,
      toggleIntro,
      setSandboxCode,
      triggerEasterEggClick,
      resetAllProgress,
    }),
    [
      progress,
      user,
      authReady,
      syncStatus,
      syncMessage,
      reduceMotion,
      setReduceMotion,
      guidedMode,
      setGuidedMode,
      theme,
      setTheme,
      toggleTheme,
      signIn,
      signOut,
      openLessonRecord,
      saveStepProgress,
      completeLesson,
      resetLesson,
      uncompleteLesson,
      toggleBookmark,
      toggleIntro,
      setSandboxCode,
      triggerEasterEggClick,
      resetAllProgress,
    ],
  );

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used inside ProgressProvider');
  return ctx;
}
