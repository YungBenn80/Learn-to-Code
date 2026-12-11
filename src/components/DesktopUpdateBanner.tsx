import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDownToLine, RefreshCw, Sparkles, X } from 'lucide-react';
import type { DesktopUpdateStatus } from '../types/desktop';

/**
 * Floating update banner rendered only inside the macOS / Electron desktop shell
 * when a GitHub Release update is available, actively downloading, or ready to install.
 */
export function DesktopUpdateBanner() {
  const [update, setUpdate] = useState<DesktopUpdateStatus | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);

  useEffect(() => {
    const bridge = window.desktopUpdater;
    if (!bridge?.isDesktop) return;

    return bridge.onUpdateStatus((payload) => {
      setUpdate(payload);
      if (payload.status === 'downloading' || payload.status === 'downloaded') {
        setDismissedVersion(null);
      }
    });
  }, []);

  if (!window.desktopUpdater?.isDesktop || !update) return null;

  const isVisiblePhase =
    update.status === 'available' ||
    update.status === 'downloading' ||
    update.status === 'downloaded';

  if (!isVisiblePhase) return null;
  if (update.status === 'available' && dismissedVersion === (update.version ?? 'latest')) {
    return null;
  }

  const pct = Math.max(0, Math.min(100, Math.round(update.percent ?? 0)));

  return (
    <AnimatePresence>
      <motion.aside
        key={`desktop-update-${update.status}`}
        role="status"
        aria-live="polite"
        initial={{ opacity: 0, y: -14, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -10, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 420, damping: 30 }}
        className="fixed bottom-5 right-5 z-50 w-[340px] max-w-[calc(100vw-2.5rem)] rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--pri-soft)] text-[var(--pri)] flex items-center justify-center shrink-0 mt-0.5">
              {update.status === 'downloaded' ? (
                <RefreshCw className="w-4 h-4" />
              ) : update.status === 'downloading' ? (
                <ArrowDownToLine className="w-4 h-4 animate-bounce" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--ink)] truncate">
                {update.status === 'downloaded'
                  ? `Update v${update.version ?? 'latest'} ready`
                  : update.status === 'downloading'
                    ? `Downloading update… ${pct}%`
                    : `Learn to Code v${update.version ?? 'new'} available`}
              </div>
              <p className="text-[11px] text-[var(--dim)] m-0 mt-0.5 leading-relaxed">
                {update.status === 'downloaded'
                  ? 'Restart to install from GitHub Releases. Your progress is saved.'
                  : update.status === 'downloading'
                    ? 'Pulling the latest signed build directly from GitHub Releases.'
                    : 'A newer macOS release is available directly from GitHub.'}
              </p>
            </div>
          </div>

          {update.status !== 'downloading' && (
            <button
              type="button"
              onClick={() => setDismissedVersion(update.version ?? 'latest')}
              aria-label="Dismiss update notification"
              className="btn-flat p-1 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {update.status === 'downloading' && (
          <div
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full rounded-full bg-[var(--surface-subtle)] border border-[var(--line)] overflow-hidden"
          >
            <motion.div
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.2 }}
              className="h-full rounded-full progress-fill-live"
            />
          </div>
        )}

        {update.status === 'available' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void window.desktopUpdater?.downloadUpdate()}
              className="btn-primary text-xs py-1.5 px-3 flex-1 justify-center"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
              Download Update
            </button>
            <button
              type="button"
              onClick={() => setDismissedVersion(update.version ?? 'latest')}
              className="btn-flat text-xs py-1.5 px-3"
            >
              Later
            </button>
          </div>
        )}

        {update.status === 'downloaded' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void window.desktopUpdater?.installUpdate()}
              className="btn-primary text-xs py-1.5 px-3 flex-1 justify-center"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Restart &amp; Install
            </button>
          </div>
        )}
      </motion.aside>
    </AnimatePresence>
  );
}
