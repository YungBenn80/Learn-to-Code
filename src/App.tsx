import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { MessageSquare, Search, X } from 'lucide-react';
import { DesktopUpdateBanner } from './components/DesktopUpdateBanner';
import { EasterEggOverlay, type EasterEggEvent } from './components/EasterEggOverlay';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeView } from './components/HomeView';
import { LessonPlayer, type ActiveTutorContext } from './components/LessonPlayer';
import { LockedGateCard } from './components/LockedGateCard';
import { MilestoneCelebrationModal } from './components/MilestoneCelebrationModal';
import { ReviewMode } from './components/ReviewMode';
import { SandboxView } from './components/SandboxView';
import { SECURITY_AUDIT_EVENT, SecurityAuditModule } from './components/SecurityAuditModule';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { ThemeSwitch } from './components/ThemeSwitch';
import { TutorDrawer } from './components/TutorDrawer';
import { ProgressProvider, useProgress } from './context/ProgressContext';
import { ALL_LESSONS, LESSON_MAP } from './data/lessons';
import {
  API_PLAYGROUND_EVENT,
  evaluateAllMilestones,
  loadCelebratedIds,
  saveCelebratedIds,
  type EvaluatedMilestone,
} from './data/milestones';
import { HABIT_LOG_EVENT } from './lib/habitTracker';
import {
  LAST_ACTIVITY_EVENT,
  loadLastActivity,
  saveLastActivity,
  type LastActivityRecord,
  type SecurityLabStage,
} from './lib/lastActivity';
import {
  getLessonUnlockState,
  getRecommendedNextLesson,
  getTabUnlockState,
} from './lib/progression';
import type { TabId } from './types/course';

function AppShell() {
  const { progress, reduceMotion, guidedMode, setGuidedMode } = useProgress();
  const doneSet = useMemo(() => new Set(progress.done), [progress.done]);
  const [activeTab, setActiveTab] = useState<TabId>('paths');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [lessonPct, setLessonPct] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [tutorOpen, setTutorOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [eggEvent, setEggEvent] = useState<EasterEggEvent | null>(null);
  const [tutorContext, setTutorContext] = useState<ActiveTutorContext & { sandboxLang?: string }>({});
  const [celebrationQueue, setCelebrationQueue] = useState<EvaluatedMilestone[]>([]);
  const [milestonePulseTick, setMilestonePulseTick] = useState(0);
  const [lastActivity, setLastActivity] = useState<LastActivityRecord | null>(loadLastActivity);
  const [securityStageReq, setSecurityStageReq] = useState<{
    stage: SecurityLabStage;
    nonce: number;
  } | null>(null);
  const celebratedIdsRef = useRef<Set<string>>(loadCelebratedIds());
  const milestoneBootstrappedRef = useRef(false);

  const activeLesson = activeLessonId ? LESSON_MAP[activeLessonId] : null;
  const inFocusMode = Boolean(activeLesson);

  const triggerEggEvent = useCallback((ev: EasterEggEvent) => {
    setEggEvent(ev);
  }, []);

  const triggerManualCelebration = useCallback((milestone: EvaluatedMilestone) => {
    setCelebrationQueue((prev) => [milestone, ...prev.filter((m) => m.id !== milestone.id)]);
  }, []);

  const dismissCurrentCelebration = useCallback(() => {
    setCelebrationQueue((prev) => prev.slice(1));
  }, []);

  useEffect(() => {
    const bump = () => setMilestonePulseTick((n) => n + 1);
    const syncActivity = () => setLastActivity(loadLastActivity());
    window.addEventListener(API_PLAYGROUND_EVENT, bump);
    window.addEventListener(SECURITY_AUDIT_EVENT, bump);
    window.addEventListener(HABIT_LOG_EVENT, bump);
    window.addEventListener(LAST_ACTIVITY_EVENT, syncActivity);
    window.addEventListener('storage', syncActivity);
    return () => {
      window.removeEventListener(API_PLAYGROUND_EVENT, bump);
      window.removeEventListener(SECURITY_AUDIT_EVENT, bump);
      window.removeEventListener(HABIT_LOG_EVENT, bump);
      window.removeEventListener(LAST_ACTIVITY_EVENT, syncActivity);
      window.removeEventListener('storage', syncActivity);
    };
  }, []);

  // Detect newly earned milestone badges and newly completed full learning paths
  useEffect(() => {
    const { allUnlocked } = evaluateAllMilestones(progress);

    // On first mount, silently record already-unlocked milestones (no arrival popups)
    if (!milestoneBootstrappedRef.current) {
      milestoneBootstrappedRef.current = true;
      let changed = false;
      for (const m of allUnlocked) {
        if (!celebratedIdsRef.current.has(m.id)) {
          celebratedIdsRef.current.add(m.id);
          changed = true;
        }
      }
      if (changed) saveCelebratedIds(celebratedIdsRef.current);
      return;
    }

    const newlyEarned = allUnlocked.filter((m) => !celebratedIdsRef.current.has(m.id));
    if (newlyEarned.length > 0) {
      for (const m of newlyEarned) {
        celebratedIdsRef.current.add(m.id);
      }
      saveCelebratedIds(celebratedIdsRef.current);
      setCelebrationQueue((prev) => {
        const existing = new Set(prev.map((p) => p.id));
        return [...prev, ...newlyEarned.filter((m) => !existing.has(m.id))];
      });
    }
  }, [progress, milestonePulseTick]);

  useEffect(() => {
    if (!eggEvent) return;
    const t = window.setTimeout(() => setEggEvent(null), 5400);
    return () => window.clearTimeout(t);
  }, [eggEvent]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else if (tutorOpen) setTutorOpen(false);
        else if (eggEvent) setEggEvent(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, tutorOpen, eggEvent]);

  // Listen for macOS top-left menu bar "Learn to Code → Settings… (Cmd+,)"
  useEffect(() => {
    const bridge = window.desktopUpdater;
    if (!bridge?.isDesktop) return;
    return bridge.onOpenSettings(() => setSettingsOpen(true));
  }, []);

  const handleSelectTab = (tab: TabId) => {
    setActiveTab(tab);
    setActiveLessonId(null);
    setSearchQuery('');
    const tabUnlock = getTabUnlockState(tab, doneSet, guidedMode);
    if (!tabUnlock.unlocked) {
      return;
    }
    if (tab === 'security') {
      setSecurityStageReq(null);
    } else if (tab === 'sandbox') {
      saveLastActivity({
        kind: 'sandbox',
        tab: 'sandbox',
        title: 'Live Code Sandbox',
        subtitle: 'Experiment with Python, JavaScript, and HTML/CSS side by side',
        contextLabel: 'Interactive Sandbox',
      });
    } else if (tab === 'review') {
      saveLastActivity({
        kind: 'review',
        tab: 'review',
        title: 'Spaced Review & Bookmarks',
        subtitle: 'Revisit completed lessons, saved concepts, and quick recall drills',
        contextLabel: 'Review Session',
      });
    }
  };

  const handleOpenLesson = (lessonId: string) => {
    const lesson = LESSON_MAP[lessonId];
    if (!lesson) return;
    const unlock = getLessonUnlockState(lessonId, doneSet, guidedMode);
    if (!unlock.unlocked) {
      if (unlock.actionLessonId && LESSON_MAP[unlock.actionLessonId]) {
        const prereq = LESSON_MAP[unlock.actionLessonId];
        setActiveTab(prereq.course);
        setActiveLessonId(prereq.id);
        setSearchQuery('');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setActiveLessonId(null);
      setActiveTab(unlock.actionTab || lesson.course);
      setSearchQuery('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setActiveTab(lesson.course);
    setActiveLessonId(lessonId);
    setSearchQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleContinueLastActivity = () => {
    const latest = loadLastActivity() ?? lastActivity;
    if (!latest) {
      const candidate =
        (progress.lastLessonId &&
          LESSON_MAP[progress.lastLessonId] &&
          getLessonUnlockState(progress.lastLessonId, doneSet, guidedMode).unlocked &&
          LESSON_MAP[progress.lastLessonId]) ||
        getRecommendedNextLesson(doneSet);
      handleOpenLesson(candidate.id);
      return;
    }

    setSearchQuery('');
    if (latest.kind === 'lesson' && latest.lessonId && LESSON_MAP[latest.lessonId]) {
      handleOpenLesson(latest.lessonId);
      return;
    }

    const tabUnlock = getTabUnlockState(latest.tab, doneSet, guidedMode);
    if (!tabUnlock.unlocked) {
      const recommended = getRecommendedNextLesson(doneSet);
      handleOpenLesson(recommended.id);
      return;
    }

    if (latest.tab === 'security') {
      setActiveLessonId(null);
      setActiveTab('security');
      setSecurityStageReq({
        stage: latest.securityStage ?? 'hub',
        nonce: Date.now(),
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setActiveLessonId(null);
    setActiveTab(latest.tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCloseLesson = () => {
    setActiveLessonId(null);
    setLessonPct(0);
  };

  const stageKey = activeLesson
    ? `lesson-${activeLesson.id}`
    : searchQuery.trim()
      ? 'search'
      : `tab-${activeTab}`;

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <div className="min-h-screen flex">
        {/* Left Sidebar (smoothly exits in Focus Mode) */}
        <AnimatePresence initial={false}>
          {!inFocusMode && (
            <motion.div
              key="sidebar-shell"
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -20, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="shrink-0"
            >
              <Sidebar
                activeTab={activeTab}
                lastActivity={lastActivity}
                onSelectTab={handleSelectTab}
                onContinueLastActivity={handleContinueLastActivity}
                onOpenSettings={() => setSettingsOpen(true)}
                onEasterEggTrigger={triggerEggEvent}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Right Stage */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Crisp Frosted Top Bar */}
          <header className="sticky top-0 z-20 bg-[var(--header-bg)] backdrop-blur-md border-b border-[var(--line)] h-[60px] px-4 lg:px-7 flex items-center justify-between gap-4 transition-colors duration-200">
            {inFocusMode ? (
              <>
                <button
                  type="button"
                  onClick={handleCloseLesson}
                  aria-label="Close lesson"
                  title="Close lesson"
                  className="btn-flat p-2 text-[var(--dim)] hover:text-[var(--ink)]"
                >
                  <X className="w-4 h-4" />
                </button>

                {/* Centered Sleek Emerald Progress Bar + Percentage */}
                <div className="flex-1 max-w-md mx-auto flex items-center gap-3">
                  <div
                    role="progressbar"
                    aria-valuenow={lessonPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Lesson progress"
                    className="flex-1 h-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--line)] overflow-hidden"
                  >
                    <motion.div
                      animate={{ width: `${lessonPct}%` }}
                      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full rounded-full progress-fill-live"
                    />
                  </div>
                  <span className="text-xs font-code font-semibold text-[var(--green-dark)] tabular-nums w-9 text-right">
                    {lessonPct}%
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <ThemeSwitch compact />
                  <button
                    type="button"
                    onClick={() => setTutorOpen(true)}
                    className="btn-flat text-xs sm:text-[13px]"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[var(--pri)]" />
                    <span>Ask tutor</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="relative flex-1 max-w-md">
                  <Search
                    className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${ALL_LESSONS.length} lessons (DevTools, TypeScript, CORS, React, SQL, Bug Hunt...)`}
                    aria-label="Search lessons"
                    className="w-full pl-9 pr-3.5 py-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] focus:border-[var(--sky)] focus:outline-none text-[13px] text-[var(--ink)] placeholder:text-[var(--muted)] transition-colors"
                  />
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <ThemeSwitch />
                  <button
                    type="button"
                    onClick={() => setTutorOpen(true)}
                    className="btn-flat text-xs sm:text-[13px]"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[var(--pri)]" />
                    <span>Ask tutor</span>
                  </button>
                </div>
              </>
            )}
          </header>

          {/* Smooth Stage Transitions */}
          <main className="flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={stageKey}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                {activeLesson ? (
                  <LessonPlayer
                    key={activeLesson.id}
                    lesson={activeLesson}
                    onClose={handleCloseLesson}
                    onOpenLesson={handleOpenLesson}
                    onContextChange={setTutorContext}
                    onProgressPct={setLessonPct}
                  />
                ) : activeTab === 'review' && !searchQuery.trim() ? (
                  (() => {
                    const reviewUnlock = getTabUnlockState('review', doneSet, guidedMode);
                    if (!reviewUnlock.unlocked) {
                      return (
                        <div className="max-w-3xl mx-auto px-5 lg:px-8 py-10">
                          <LockedGateCard
                            title="Review Mode unlocks after 2 lessons"
                            subtitle="Spaced repetition & concept drills"
                            unlock={reviewUnlock}
                            onPrimaryAction={() =>
                              reviewUnlock.actionLessonId
                                ? handleOpenLesson(reviewUnlock.actionLessonId)
                                : handleSelectTab('python')
                            }
                            onUnlockFreeExplore={() => setGuidedMode(false)}
                          />
                        </div>
                      );
                    }
                    return (
                      <ReviewMode
                        onGoToPaths={() => handleSelectTab('paths')}
                        onOpenLesson={handleOpenLesson}
                      />
                    );
                  })()
                ) : activeTab === 'security' && !searchQuery.trim() ? (
                  (() => {
                    const secUnlock = getTabUnlockState('security', doneSet, guidedMode);
                    if (!secUnlock.unlocked) {
                      return (
                        <div className="max-w-3xl mx-auto px-5 lg:px-8 py-10">
                          <LockedGateCard
                            title="Security Audit Lab unlocks after your coding foundation"
                            subtitle="XSS · CSRF · SQLi · Zero Trust · Redis Tokens · Webhook HMAC · DDoS/WAF"
                            unlock={secUnlock}
                            onPrimaryAction={() =>
                              secUnlock.actionLessonId
                                ? handleOpenLesson(secUnlock.actionLessonId)
                                : handleSelectTab('python')
                            }
                            onUnlockFreeExplore={() => setGuidedMode(false)}
                          />
                        </div>
                      );
                    }
                    return (
                      <SecurityAuditModule
                        initialStage={securityStageReq?.stage}
                        initialStageNonce={securityStageReq?.nonce}
                        onContextChange={setTutorContext}
                        onBackToHome={() => handleSelectTab('paths')}
                      />
                    );
                  })()
                ) : activeTab === 'sandbox' && !searchQuery.trim() ? (
                  (() => {
                    const sandboxUnlock = getTabUnlockState('sandbox', doneSet, guidedMode);
                    if (!sandboxUnlock.unlocked) {
                      return (
                        <div className="max-w-3xl mx-auto px-5 lg:px-8 py-10">
                          <LockedGateCard
                            title="Live Code Sandbox unlocks after Lesson 01"
                            subtitle="Python · JavaScript · HTML & CSS playground"
                            unlock={sandboxUnlock}
                            onPrimaryAction={() =>
                              sandboxUnlock.actionLessonId
                                ? handleOpenLesson(sandboxUnlock.actionLessonId)
                                : handleSelectTab('python')
                            }
                            onUnlockFreeExplore={() => setGuidedMode(false)}
                          />
                        </div>
                      );
                    }
                    return <SandboxView onContextChange={setTutorContext} />;
                  })()
                ) : (
                  <HomeView
                    activeTab={activeTab}
                    searchQuery={searchQuery}
                    lastActivity={lastActivity}
                    onSelectTab={handleSelectTab}
                    onOpenLesson={handleOpenLesson}
                    onContinueLastActivity={handleContinueLastActivity}
                    onClearSearch={() => setSearchQuery('')}
                    onContextChange={setTutorContext}
                    onCelebrateMilestone={triggerManualCelebration}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        {/* Celebratory Multi-Stage Confetti & Spring Physics Milestone Modal */}
        <MilestoneCelebrationModal
          milestone={celebrationQueue[0] ?? null}
          queueRemaining={Math.max(0, celebrationQueue.length - 1)}
          reduceMotion={reduceMotion}
          onDismiss={dismissCurrentCelebration}
        />

        {/* Interactive Multi-Variety Easter Egg Pop-ups */}
        <EasterEggOverlay
          event={eggEvent}
          reduceMotion={reduceMotion}
          onDismiss={() => setEggEvent(null)}
        />

        {/* AI Tutor Drawer */}
        <TutorDrawer open={tutorOpen} onClose={() => setTutorOpen(false)} context={tutorContext} />

        {/* Settings & Cloud Sync Modal */}
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

        {/* macOS Desktop GitHub Releases Auto-Update Banner */}
        <DesktopUpdateBanner />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ProgressProvider>
        <AppShell />
      </ProgressProvider>
    </ErrorBoundary>
  );
}
