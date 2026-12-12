const fs = require('fs');
const path = require('path');

const ALLOWED_KEY_PREFIX = 'learn_to_code_';
const MAX_KEYS = 64;
const MAX_VALUE_LENGTH = 512 * 1024; // 512 KB per key

/**
 * Atomic disk-backed key-value store for the Electron desktop app.
 * Persists all learn_to_code_* progress keys inside macOS Application Support
 * (app.getPath('userData')) so progress survives full app quits, port changes,
 * Chromium cache clears, and app updates.
 */
function createLocalProgressStore(userDataDir) {
  const storeDir = path.resolve(userDataDir);
  const storeFile = path.join(storeDir, 'local-progress-store.json');
  const backupFile = path.join(storeDir, 'local-progress-store.bak.json');
  const tempFile = path.join(storeDir, 'local-progress-store.tmp.json');

  let cache = null;

  function isValidKey(key) {
    return (
      typeof key === 'string' &&
      key.startsWith(ALLOWED_KEY_PREFIX) &&
      key.length <= 128 &&
      /^[a-zA-Z0-9_.-]+$/.test(key)
    );
  }

  function sanitizeMap(raw) {
    const clean = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
    let count = 0;
    for (const [k, v] of Object.entries(raw)) {
      if (count >= MAX_KEYS) break;
      if (!isValidKey(k)) continue;
      if (typeof v !== 'string') continue;
      clean[k] = v.length > MAX_VALUE_LENGTH ? v.slice(0, MAX_VALUE_LENGTH) : v;
      count += 1;
    }
    return clean;
  }

  function readJsonSafe(filePath) {
    try {
      if (!fs.existsSync(filePath)) return null;
      const raw = fs.readFileSync(filePath, 'utf8');
      if (!raw.trim()) return null;
      const parsed = JSON.parse(raw);
      return sanitizeMap(parsed);
    } catch {
      return null;
    }
  }

  function ensureLoaded() {
    if (cache !== null) return cache;
    const primary = readJsonSafe(storeFile);
    if (primary !== null) {
      cache = primary;
      return cache;
    }
    const backup = readJsonSafe(backupFile);
    if (backup !== null) {
      cache = backup;
      persistToDisk(cache);
      return cache;
    }
    cache = {};
    return cache;
  }

  function persistToDisk(data) {
    try {
      fs.mkdirSync(storeDir, { recursive: true });
      const serialized = JSON.stringify(data, null, 2);
      fs.writeFileSync(tempFile, serialized, 'utf8');
      if (fs.existsSync(storeFile)) {
        try {
          fs.copyFileSync(storeFile, backupFile);
        } catch {
          // Non-fatal if backup copy cannot be refreshed
        }
      }
      fs.renameSync(tempFile, storeFile);
      return true;
    } catch (err) {
      console.error('[Learn to Code] Failed to persist local progress file:', err);
      return false;
    }
  }

  return {
    storeFile,
    storeDir,
    readAll() {
      return { ...ensureLoaded() };
    },
    setKey(key, value) {
      if (!isValidKey(key) || typeof value !== 'string') return false;
      const data = ensureLoaded();
      if (!(key in data) && Object.keys(data).length >= MAX_KEYS) return false;
      data[key] = value.length > MAX_VALUE_LENGTH ? value.slice(0, MAX_VALUE_LENGTH) : value;
      return persistToDisk(data);
    },
    removeKey(key) {
      if (!isValidKey(key)) return false;
      const data = ensureLoaded();
      if (!(key in data)) return true;
      delete data[key];
      return persistToDisk(data);
    },
    replaceAll(nextMap) {
      cache = sanitizeMap(nextMap);
      return persistToDisk(cache);
    },
    mergeAndFlush(snapshot) {
      const data = ensureLoaded();
      const incoming = sanitizeMap(snapshot);
      cache = { ...data, ...incoming };
      return persistToDisk(cache);
    },
  };
}

module.exports = { createLocalProgressStore };
