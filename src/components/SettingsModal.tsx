import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownToLine, Cloud, ExternalLink, FolderOpen, HardDrive, LogIn, LogOut, RefreshCw, Trash2, X } from 'lucide-react';
import { useProgress } from '../context/ProgressContext';
import { COURSES } from '../data/curriculumMeta';
import { ALL_LESSONS } from '../data/lessons';
import type { DesktopRepoConfig, DesktopUpdateStatus } from '../types/desktop';
import { ThemeSwitch } from './ThemeSwitch';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const {
    user,
    syncStatus,
    syncMessage,
    reduceMotion,
    setReduceMotion,
    guidedMode,
    setGuidedMode,
    signIn,
    signOut,
    resetAllProgress,
  } = useProgress();

  const [confirmReset, setConfirmReset] = useState(false);
  const [authError, setAuthError] = useState('');
  const isDesktopApp = Boolean(window.desktopUpdater?.isDesktop);
  const [desktopVersion, setDesktopVersion] = useState<string>('');
  const [desktopRepo, setDesktopRepo] = useState<DesktopRepoConfig | null>(null);
  const [updateState, setUpdateState] = useState<DesktopUpdateStatus>({ status: 'idle' });

  useEffect(() => {
    const bridge = window.desktopUpdater;
    if (!open || !bridge?.isDesktop) return;

    let active = true;
    void bridge.getAppVersion().then((v) => {
      if (active) setDesktopVersion(v);
    });
    void bridge.getRepoConfig().then((cfg) => {
      if (active) setDesktopRepo(cfg);
    });

    const unsub = bridge.onUpdateStatus((payload) => {
      if (active) setUpdateState(payload);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [open]);

  const handleSignIn = async () => {
    setAuthError('');
    try {
      await signIn();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.');
    }
  };

  const handleReset = async () => {
    await resetAllProgress();
    setConfirmReset(false);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Settings"
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 390, damping: 28 }}
            className="relative z-10 w-full max-w-md max-h-[90vh] flex flex-col bg-[var(--surface)] border border-[var(--line)] rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--line)] flex items-center justify-between bg-[var(--surface-2)]">
              <h2 className="text-sm font-bold text-[var(--ink)]">Settings & Cloud Sync</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close settings"
                className="btn-flat p-1.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-5 space-y-5 text-sm overflow-y-auto">
              {/* Local-First Storage Section */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                  <HardDrive className="w-4 h-4 text-[var(--pri)]" />
                  Local progress save (primary)
                </div>

                <div className="rounded-xl p-3.5 bg-[var(--surface-2)] border border-[var(--line)] space-y-2.5">
                  <p className="text-xs text-[var(--dim)] m-0 leading-relaxed">
                    {window.desktopStorage?.isDiskBacked
                      ? 'Your lessons, saved answers, coding streak, and sandbox code are saved automatically to your Mac on every step and always take priority over optional cloud backup.'
                      : 'Your lessons, saved answers, coding streak, and sandbox code are saved automatically on this device and always take priority over optional cloud backup.'}
                  </p>
                  {window.desktopStorage?.isDiskBacked && (
                    <button
                      type="button"
                      onClick={() => void window.desktopStorage?.revealInFinder()}
                      className="btn-flat text-xs py-1.5 px-3"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Show Save File in Finder
                    </button>
                  )}
                </div>
              </div>

              {/* Optional Cloud Backup Section */}
              <div className="space-y-2.5 pt-3.5 border-t border-[var(--line-subtle)]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                  <Cloud className="w-4 h-4 text-[var(--green)]" />
                  Optional cloud backup
                </div>

                {user ? (
                  <div className="rounded-xl p-4 bg-[var(--surface-2)] border border-[var(--line)] space-y-3">
                    <div className="text-xs text-[var(--dim)] space-y-0.5">
                      <div className="font-semibold text-[var(--ink)]">{user.displayName || 'Signed in'}</div>
                      <div>{user.email}</div>
                      <div className="text-[var(--green-dark)] font-medium pt-0.5">
                        {syncStatus === 'syncing'
                          ? 'Backing up local progress to Cloud Firestore...'
                          : syncStatus === 'error'
                            ? syncMessage || 'Cloud backup paused — saved locally'
                            : 'Backed up to Cloud Firestore (local save prioritized)'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void signOut()}
                      className="btn-flat text-xs py-1.5 px-3"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign out
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl p-4 bg-[var(--surface-2)] border border-[var(--line)] space-y-3">
                    <p className="text-xs text-[var(--dim)] m-0 leading-relaxed">
                      Sign in with Google only if you also want a secondary cloud copy across devices. Your local save remains the primary source of truth.
                    </p>
                    <button type="button" onClick={() => void handleSignIn()} className="btn-primary text-xs">
                      <LogIn className="w-3.5 h-3.5" />
                      Sign in with Google
                    </button>
                    {authError && <p className="text-xs text-[var(--danger)] m-0">{authError}</p>}
                  </div>
                )}
              </div>

              {/* Appearance / Dark Mode Toggle */}
              <div className="flex items-center justify-between gap-4 pt-3.5 border-t border-[var(--line-subtle)]">
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">Dark mode</div>
                  <div className="text-xs text-[var(--dim)]">Switch between Light and Dark studio themes</div>
                </div>
                <ThemeSwitch />
              </div>

              {/* Guided Sequence Lock Preference */}
              <div className="flex items-center justify-between gap-4 pt-3.5 border-t border-[var(--line-subtle)]">
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">Guided sequence lock</div>
                  <div className="text-xs text-[var(--dim)]">
                    Unlocks lessons, tracks, paths, and labs step-by-step for beginners (turn off for Free Explore)
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={guidedMode}
                  aria-label="Toggle guided sequence lock"
                  onClick={() => setGuidedMode(!guidedMode)}
                  className={`relative inline-flex items-center w-11 h-6 rounded-full border p-0.5 transition-colors cursor-pointer shrink-0 ${
                    guidedMode
                      ? 'bg-[var(--pri-btn)] border-[var(--pri-btn)]'
                      : 'bg-[var(--surface-subtle)] border-[var(--line)]'
                  }`}
                >
                  <motion.span
                    animate={{ x: guidedMode ? 20 : 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                    className="w-4.5 h-4.5 rounded-full bg-white shadow-xs"
                  />
                </button>
              </div>

              {/* Motion Preference */}
              <div className="flex items-center justify-between gap-4 pt-3.5 border-t border-[var(--line-subtle)]">
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">Reduce motion</div>
                  <div className="text-xs text-[var(--dim)]">Turns off confetti and transition animations</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={reduceMotion}
                  aria-label="Toggle reduce motion"
                  onClick={() => setReduceMotion(!reduceMotion)}
                  className={`relative inline-flex items-center w-11 h-6 rounded-full border p-0.5 transition-colors cursor-pointer shrink-0 ${
                    reduceMotion
                      ? 'bg-[var(--pri-btn)] border-[var(--pri-btn)]'
                      : 'bg-[var(--surface-subtle)] border-[var(--line)]'
                  }`}
                >
                  <motion.span
                    animate={{ x: reduceMotion ? 20 : 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 32 }}
                    className="w-4.5 h-4.5 rounded-full bg-white shadow-xs"
                  />
                </button>
              </div>

              {/* macOS Desktop App & GitHub Releases Auto-Update (Electron only) */}
              {isDesktopApp && (
                <div className="pt-3.5 border-t border-[var(--line-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                      <RefreshCw className="w-3.5 h-3.5 text-[var(--sky)]" />
                      Desktop Updates (GitHub)
                    </div>
                    {desktopVersion && (
                      <span className="text-[11px] font-code text-[var(--muted)]">
                        v{desktopVersion}
                      </span>
                    )}
                  </div>

                  <div className="rounded-xl p-3.5 bg-[var(--surface-2)] border border-[var(--line)] space-y-2.5">
                    <p className="text-xs text-[var(--dim)] m-0 leading-relaxed">
                      {updateState.message ||
                        'Pulls the latest macOS release directly from GitHub. You can also trigger this anytime from the top-left menu bar (Learn to Code → Check for Updates…).'}
                    </p>

                    {updateState.status === 'downloading' && (
                      <div className="h-1.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full progress-fill-live"
                          animate={{
                            width: `${Math.max(0, Math.min(100, Math.round(updateState.percent ?? 0)))}%`,
                          }}
                          transition={{ duration: 0.2 }}
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      {updateState.status === 'available' ? (
                        <button
                          type="button"
                          onClick={() => void window.desktopUpdater?.downloadUpdate()}
                          className="btn-primary text-xs py-1.5 px-3"
                        >
                          <ArrowDownToLine className="w-3.5 h-3.5" />
                          Download v{updateState.version ?? 'latest'}
                        </button>
                      ) : updateState.status === 'downloaded' ? (
                        <button
                          type="button"
                          onClick={() => void window.desktopUpdater?.installUpdate()}
                          className="btn-primary text-xs py-1.5 px-3"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Restart &amp; Install
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                          onClick={() => void window.desktopUpdater?.checkForUpdates()}
                          className="btn-flat text-xs py-1.5 px-3 disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${updateState.status === 'checking' ? 'animate-spin' : ''}`}
                          />
                          {updateState.status === 'checking' ? 'Checking…' : 'Check for Updates'}
                        </button>
                      )}

                      {desktopRepo?.configured && (
                        <button
                          type="button"
                          onClick={() => void window.desktopUpdater?.openReleasesPage()}
                          className="btn-flat text-xs py-1.5 px-2.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Releases
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Honest Scope Note */}
              <div className="pt-3.5 border-t border-[var(--line-subtle)] text-xs text-[var(--dim)] leading-relaxed">
                <strong className="font-semibold text-[var(--ink)]">About Learn to Code:</strong> {ALL_LESSONS.length} bite-sized lessons across {COURSES.length} tracks — an all-in-one hands-on guide to reading code, diagnosing frontend-to-backend bugs, and supervising AI-built apps. Python runs in-browser via Pyodide WebAssembly, JavaScript runs in an isolated Web Worker, and the AI tutor runs through Gemini on the server.
              </div>

              {/* Danger Zone: Reset Progress */}
              <div className="pt-3.5 border-t border-[var(--line-subtle)]">
                <AnimatePresence mode="wait" initial={false}>
                  {!confirmReset ? (
                    <motion.button
                      key="reset-trigger"
                      type="button"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      onClick={() => setConfirmReset(true)}
                      className="text-xs font-semibold text-[var(--danger)] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Reset all lesson progress
                    </motion.button>
                  ) : (
                    <motion.div
                      key="reset-confirm"
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      className="rounded-xl p-3.5 bg-[var(--danger-soft)] border border-[var(--danger)]/35 space-y-2.5"
                    >
                      <p className="text-xs text-[var(--danger)] font-semibold m-0">
                        This clears all completed lessons, saved answers, and your streak. Are you sure?
                      </p>
                      <div className="flex items-center gap-2">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() => void handleReset()}
                          className="px-3.5 py-2 rounded-lg bg-[var(--danger)] text-white text-xs font-semibold cursor-pointer"
                        >
                          Yes, reset everything
                        </motion.button>
                        <button
                          type="button"
                          onClick={() => setConfirmReset(false)}
                          className="btn-flat text-xs py-1.5 px-3"
                        >
                          Cancel
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
