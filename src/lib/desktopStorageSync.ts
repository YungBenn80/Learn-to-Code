const KEY_PREFIX = 'learn_to_code_';

let initialized = false;

function collectLocalSnapshot(): Record<string, string> {
  const snapshot: Record<string, string> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(KEY_PREFIX)) continue;
      const v = window.localStorage.getItem(k);
      if (typeof v === 'string') {
        snapshot[k] = v;
      }
    }
  } catch {
    // ignore storage access errors
  }
  return snapshot;
}

/**
 * Synchronously hydrates browser localStorage from Electron's atomic disk store
 * (~/Library/Application Support/Learn to Code/local-progress-store.json) BEFORE
 * React boots, and mirrors every localStorage write/delete immediately to disk.
 *
 * Also flushes synchronously on pagehide/beforeunload so pressing Cmd+Q right
 * after completing a lesson never drops a single byte of progress.
 */
export function initDesktopStorageSync() {
  if (initialized) return;
  initialized = true;

  const bridge = window.desktopStorage;
  if (!bridge?.isDiskBacked) return;

  const proto = Storage.prototype;
  const nativeSetItem = proto.setItem;
  const nativeRemoveItem = proto.removeItem;
  const nativeClear = proto.clear;

  // 1. Hydrate localStorage synchronously from disk before React reads initial state.
  //    Disk store is the primary local source of truth; if localStorage already has
  //    additional keys not yet on disk (e.g. first upgrade from an older build),
  //    merge them up to disk immediately.
  try {
    const diskData = bridge.readAllSync() || {};
    let hasMissingDiskKeys = false;

    for (const [key, value] of Object.entries(diskData)) {
      if (key.startsWith(KEY_PREFIX) && typeof value === 'string') {
        nativeSetItem.call(window.localStorage, key, value);
      }
    }

    const currentSnapshot = collectLocalSnapshot();
    for (const key of Object.keys(currentSnapshot)) {
      if (!(key in diskData)) {
        hasMissingDiskKeys = true;
        break;
      }
    }
    if (hasMissingDiskKeys) {
      bridge.flushSync(currentSnapshot);
    }
  } catch {
    // non-fatal; app still functions with normal localStorage
  }

  // 2. Intercept all localStorage mutations in this renderer and mirror straight to disk
  proto.setItem = function setItemWithDiskMirror(key: string, value: string) {
    nativeSetItem.call(this, key, value);
    if (this === window.localStorage && typeof key === 'string' && key.startsWith(KEY_PREFIX)) {
      try {
        bridge.setItemSync(key, String(value));
      } catch {
        // ignore IPC error
      }
    }
  };

  proto.removeItem = function removeItemWithDiskMirror(key: string) {
    nativeRemoveItem.call(this, key);
    if (this === window.localStorage && typeof key === 'string' && key.startsWith(KEY_PREFIX)) {
      try {
        bridge.removeItemSync(key);
      } catch {
        // ignore IPC error
      }
    }
  };

  proto.clear = function clearWithDiskMirror() {
    nativeClear.call(this);
    if (this === window.localStorage) {
      try {
        bridge.replaceAllSync({});
      } catch {
        // ignore IPC error
      }
    }
  };

  // 3. Final synchronous flush on app close / reload / hide
  const flushNow = () => {
    try {
      bridge.flushSync(collectLocalSnapshot());
    } catch {
      // ignore flush error during unload
    }
  };

  window.addEventListener('beforeunload', flushNow);
  window.addEventListener('pagehide', flushNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushNow();
  });
}
