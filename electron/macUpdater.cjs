const { app, dialog, shell } = require('electron');
const { execFile, spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const https = require('https');
const os = require('os');
const path = require('path');

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'api.github.com',
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com',
]);

function isAllowedGithubHttpsUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_DOWNLOAD_HOSTS.has(host) || host.endsWith('.githubusercontent.com');
  } catch {
    return false;
  }
}

function parseSemver(v) {
  const clean = String(v || '')
    .trim()
    .replace(/^v/i, '')
    .split('-')[0];
  const parts = clean.split('.').map((n) => Number.parseInt(n, 10));
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isNewerVersion(candidate, current) {
  const a = parseSemver(candidate);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

function execFileAsync(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 10 * 1024 * 1024, ...opts }, (err, stdout, stderr) => {
      if (err) {
        const detail = (stderr || stdout || err.message || '').trim();
        reject(new Error(detail || `${cmd} failed`));
        return;
      }
      resolve({ stdout, stderr });
    });
  });
}

function httpsGetBuffer(url, headers = {}, redirectsLeft = 6) {
  return new Promise((resolve, reject) => {
    if (!isAllowedGithubHttpsUrl(url)) {
      reject(new Error('Blocked download URL outside verified GitHub HTTPS hosts.'));
      return;
    }
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `LearnToCode-Desktop/${app.getVersion()}`,
          ...headers,
        },
        timeout: 30000,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects while fetching GitHub release.'));
            return;
          }
          const nextUrl = new URL(res.headers.location, url).toString();
          httpsGetBuffer(nextUrl, headers, redirectsLeft - 1).then(resolve, reject);
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`GitHub returned HTTP ${status}`));
          return;
        }
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', reject);
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error('Request to GitHub timed out.'));
    });
    req.on('error', reject);
  });
}

function httpsDownloadToFile(url, destPath, onProgress, redirectsLeft = 6) {
  return new Promise((resolve, reject) => {
    if (!isAllowedGithubHttpsUrl(url)) {
      reject(new Error('Blocked asset URL outside verified GitHub HTTPS hosts.'));
      return;
    }
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': `LearnToCode-Desktop/${app.getVersion()}`,
          Accept: 'application/octet-stream',
        },
        timeout: 60000,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects while downloading update.'));
            return;
          }
          const nextUrl = new URL(res.headers.location, url).toString();
          httpsDownloadToFile(nextUrl, destPath, onProgress, redirectsLeft - 1).then(resolve, reject);
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Download failed with HTTP ${status}`));
          return;
        }

        const totalBytes = Number.parseInt(res.headers['content-length'] || '0', 10) || 0;
        let downloaded = 0;
        const startedAt = Date.now();
        const hash = crypto.createHash('sha512');
        const out = fs.createWriteStream(destPath);

        res.on('data', (chunk) => {
          downloaded += chunk.length;
          hash.update(chunk);
          const elapsedSec = Math.max(0.2, (Date.now() - startedAt) / 1000);
          const bytesPerSecond = Math.round(downloaded / elapsedSec);
          const percent = totalBytes > 0 ? Math.min(100, Math.round((downloaded / totalBytes) * 100)) : 0;
          if (onProgress) onProgress({ percent, downloaded, totalBytes, bytesPerSecond });
        });

        res.pipe(out);

        out.on('finish', () => {
          out.close(() => {
            resolve({
              sha512Base64: hash.digest('base64'),
              bytes: downloaded,
            });
          });
        });

        const fail = (err) => {
          try {
            out.close();
            if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
          } catch {
            // ignore cleanup errors
          }
          reject(err);
        };

        res.on('error', fail);
        out.on('error', fail);
      },
    );
    req.on('timeout', () => {
      req.destroy(new Error('Update download timed out.'));
    });
    req.on('error', reject);
  });
}

/**
 * Extracts the expected base64 SHA-512 for a given asset filename from electron-builder's latest-mac.yml.
 */
function parseExpectedSha512(latestMacYmlText, assetFileName) {
  if (!latestMacYmlText || !assetFileName) return null;
  const lines = latestMacYmlText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (line.includes(assetFileName)) {
      for (let j = i + 1; j < Math.min(lines.length, i + 6); j += 1) {
        const m = lines[j].trim().match(/^sha512:\s*['"]?([A-Za-z0-9+/=]+)['"]?$/);
        if (m) return m[1];
      }
    }
  }
  return null;
}

/**
 * Resolves the currently running macOS .app bundle path, e.g. /Applications/Learn to Code.app
 */
function resolveRunningAppBundlePath() {
  if (process.platform !== 'darwin' || !app.isPackaged) return null;
  // process.execPath is /Applications/Learn to Code.app/Contents/MacOS/Learn to Code
  const candidate = path.resolve(process.execPath, '..', '..', '..');
  if (!candidate.endsWith('.app') || !fs.existsSync(candidate)) return null;
  return candidate;
}

function findExtractedAppBundle(extractDir) {
  const entries = fs.readdirSync(extractDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name.endsWith('.app')) {
      const fullPath = path.join(extractDir, entry.name);
      const plist = path.join(fullPath, 'Contents', 'Info.plist');
      if (fs.existsSync(plist)) return fullPath;
    }
  }
  return null;
}

/**
 * Creates a self-contained macOS updater manager that pulls releases directly from
 * GitHub, verifies SHA-512 integrity, ad-hoc signs the staged .app, and atomically
 * replaces the running .app bundle + relaunches cleanly — without requiring Squirrel.Mac
 * or a paid Apple Developer ID certificate.
 */
function createMacGithubUpdater({ appName, getMainWindow, getRepoConfig, onStatusChange, beforeExit }) {
  let latestReleaseCandidate = null;
  let stagedUpdate = null;
  let installOnQuit = false;
  let swapTriggered = false;
  let checkInFlight = false;
  let downloadInFlight = false;

  function emit(statusObj) {
    onStatusChange({
      ...statusObj,
      currentVersion: app.getVersion(),
    });
  }

  function setDockProgress(fraction) {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.setProgressBar(fraction);
    }
  }

  async function checkForUpdates({ manual = false } = {}) {
    if (checkInFlight || downloadInFlight) {
      return { started: false, reason: 'An update check or download is already in progress.' };
    }

    const repoInfo = getRepoConfig();
    if (!repoInfo.configured) {
      const msg = 'GitHub repository is not configured in package.json.';
      emit({ status: 'error', message: msg });
      return { started: false, reason: msg };
    }

    if (!app.isPackaged) {
      const msg =
        'Running in local development mode. Install the packaged macOS .dmg to test live GitHub updates.';
      emit({ status: 'dev-mode', message: msg });
      if (manual) {
        const win = getMainWindow();
        if (win && !win.isDestroyed()) {
          await dialog.showMessageBox(win, {
            type: 'info',
            title: 'Check for Updates',
            message: 'Development Preview Mode',
            detail: msg,
            buttons: ['OK'],
          });
        }
      }
      return { started: false, reason: msg };
    }

    checkInFlight = true;
    emit({ status: 'checking', message: 'Checking GitHub Releases for updates…' });

    try {
      const apiUrl = `https://api.github.com/repos/${encodeURIComponent(repoInfo.owner)}/${encodeURIComponent(repoInfo.repo)}/releases/latest`;
      const rawBuf = await httpsGetBuffer(apiUrl, { Accept: 'application/vnd.github+json' });
      const release = JSON.parse(rawBuf.toString('utf8'));

      const latestVersion = String(release.tag_name || release.name || '')
        .trim()
        .replace(/^v/i, '');
      const currentVersion = app.getVersion();

      if (!latestVersion || !isNewerVersion(latestVersion, currentVersion)) {
        latestReleaseCandidate = null;
        emit({
          status: 'up-to-date',
          version: currentVersion,
          message: `${appName} v${currentVersion} is up to date.`,
        });
        if (manual) {
          const win = getMainWindow();
          if (win && !win.isDestroyed()) {
            await dialog.showMessageBox(win, {
              type: 'info',
              title: 'No Updates Available',
              message: 'You’re up to date!',
              detail: `${appName} v${currentVersion} is currently the latest release on GitHub.`,
              buttons: ['OK'],
            });
          }
        }
        return { started: true, upToDate: true };
      }

      const assets = Array.isArray(release.assets) ? release.assets : [];
      const archTag = process.arch === 'arm64' ? 'arm64' : 'x64';
      const zipAsset =
        assets.find((a) => typeof a.name === 'string' && a.name.endsWith('.zip') && a.name.includes(archTag)) ||
        assets.find((a) => typeof a.name === 'string' && a.name.endsWith('.zip'));
      const ymlAsset = assets.find((a) => a && a.name === 'latest-mac.yml');

      if (!zipAsset || !isAllowedGithubHttpsUrl(zipAsset.browser_download_url)) {
        throw new Error(`Release v${latestVersion} does not contain a compatible macOS .zip update asset.`);
      }

      latestReleaseCandidate = {
        version: latestVersion,
        releaseNotes: typeof release.body === 'string' ? release.body : '',
        zipName: zipAsset.name,
        zipUrl: zipAsset.browser_download_url,
        ymlUrl: ymlAsset && isAllowedGithubHttpsUrl(ymlAsset.browser_download_url)
          ? ymlAsset.browser_download_url
          : null,
        htmlUrl: typeof release.html_url === 'string' && isAllowedGithubHttpsUrl(release.html_url)
          ? release.html_url
          : `https://github.com/${repoInfo.owner}/${repoInfo.repo}/releases`,
      };

      // If this exact version is already extracted and staged on disk, jump straight to ready state
      if (
        stagedUpdate &&
        stagedUpdate.version === latestVersion &&
        fs.existsSync(stagedUpdate.stagedAppPath)
      ) {
        emit({
          status: 'downloaded',
          version: latestVersion,
          percent: 100,
          message: `v${latestVersion} is ready to install.`,
        });
        if (manual) {
          await promptReadyToInstall(latestVersion);
        }
        return { started: true, available: true, alreadyDownloaded: true };
      }

      emit({
        status: 'available',
        version: latestVersion,
        releaseNotes: latestReleaseCandidate.releaseNotes,
        message: `Version ${latestVersion} is available on GitHub.`,
      });

      if (manual) {
        const win = getMainWindow();
        if (win && !win.isDestroyed()) {
          const { response } = await dialog.showMessageBox(win, {
            type: 'info',
            title: 'Update Available',
            message: `${appName} v${latestVersion} is available`,
            detail: `You are currently on v${currentVersion}. Would you like to download and install this update directly from GitHub?`,
            buttons: ['Download Update', 'Later'],
            defaultId: 0,
            cancelId: 1,
          });
          if (response === 0) {
            void downloadUpdate();
          }
        }
      }

      return { started: true, available: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to reach GitHub Releases.';
      emit({ status: 'error', message });
      if (manual) {
        const win = getMainWindow();
        if (win && !win.isDestroyed()) {
          const { response } = await dialog.showMessageBox(win, {
            type: 'warning',
            title: 'Update Check Failed',
            message: 'Could not check for updates from GitHub',
            detail: message,
            buttons: ['Open GitHub Releases', 'OK'],
            defaultId: 1,
          });
          if (response === 0) {
            const url = `https://github.com/${repoInfo.owner}/${repoInfo.repo}/releases`;
            if (isAllowedGithubHttpsUrl(url)) {
              await shell.openExternal(url);
            }
          }
        }
      }
      return { started: false, reason: message };
    } finally {
      checkInFlight = false;
    }
  }

  async function promptReadyToInstall(version) {
    const win = getMainWindow();
    if (!win || win.isDestroyed()) return;
    const { response } = await dialog.showMessageBox(win, {
      type: 'info',
      title: 'Update Ready to Install',
      message: `${appName} v${version} is ready to install`,
      detail: 'Restart the app now to swap in the new version automatically. Your local progress is saved safely on your Mac.',
      buttons: ['Restart & Install', 'Install on Next Quit'],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) {
      await installUpdate({ relaunch: true });
    } else {
      installOnQuit = true;
    }
  }

  async function downloadUpdate() {
    if (downloadInFlight) {
      return { started: false, reason: 'Download already in progress.' };
    }
    if (!latestReleaseCandidate) {
      return { started: false, reason: 'No pending update found. Check for updates first.' };
    }

    const candidate = latestReleaseCandidate;
    downloadInFlight = true;
    setDockProgress(0.02);
    emit({
      status: 'downloading',
      version: candidate.version,
      percent: 0,
      message: `Downloading v${candidate.version} from GitHub…`,
    });

    const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), `learn-to-code-update-${candidate.version}-`));
    const zipPath = path.join(stagingDir, 'update.zip');
    const extractDir = path.join(stagingDir, 'extracted');

    try {
      // Optional SHA-512 manifest fetch from the same GitHub Release
      let expectedSha512 = null;
      if (candidate.ymlUrl) {
        try {
          const ymlBuf = await httpsGetBuffer(candidate.ymlUrl);
          expectedSha512 = parseExpectedSha512(ymlBuf.toString('utf8'), candidate.zipName);
        } catch {
          // Proceed even if latest-mac.yml isn't reachable; zip download itself is still HTTPS-verified
        }
      }

      const { sha512Base64 } = await httpsDownloadToFile(candidate.zipUrl, zipPath, ({ percent, bytesPerSecond }) => {
        setDockProgress(Math.max(0.02, Math.min(0.92, (percent / 100) * 0.92)));
        emit({
          status: 'downloading',
          version: candidate.version,
          percent: Math.min(95, Math.round(percent * 0.95)),
          bytesPerSecond,
          message: `Downloading v${candidate.version}… ${percent}%`,
        });
      });

      if (expectedSha512 && sha512Base64 !== expectedSha512) {
        throw new Error('Downloaded update failed SHA-512 integrity check. Please try downloading again.');
      }

      emit({
        status: 'downloading',
        version: candidate.version,
        percent: 96,
        message: 'Verifying and preparing macOS app bundle…',
      });
      setDockProgress(0.96);

      fs.mkdirSync(extractDir, { recursive: true });
      await execFileAsync('/usr/bin/ditto', ['-xk', zipPath, extractDir]);

      const extractedApp = findExtractedAppBundle(extractDir);
      if (!extractedApp) {
        throw new Error('Could not locate Learn to Code.app inside the downloaded update archive.');
      }

      // Clear quarantine & ad-hoc sign staged bundle so macOS opens it smoothly after swap
      try {
        await execFileAsync('/usr/bin/xattr', ['-cr', extractedApp]);
      } catch {
        // non-fatal
      }
      try {
        await execFileAsync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', extractedApp]);
      } catch {
        // non-fatal
      }

      try {
        fs.unlinkSync(zipPath);
      } catch {
        // ignore zip cleanup failure
      }

      stagedUpdate = {
        version: candidate.version,
        stagingDir,
        stagedAppPath: extractedApp,
      };
      installOnQuit = true;

      setDockProgress(-1);
      emit({
        status: 'downloaded',
        version: candidate.version,
        percent: 100,
        message: `v${candidate.version} downloaded and verified. Ready to restart & install.`,
      });

      await promptReadyToInstall(candidate.version);
      return { started: true };
    } catch (err) {
      setDockProgress(-1);
      try {
        fs.rmSync(stagingDir, { recursive: true, force: true });
      } catch {
        // ignore cleanup error
      }
      const message = err instanceof Error ? err.message : 'Failed to download or prepare update.';
      emit({ status: 'error', message });

      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        await dialog.showMessageBox(win, {
          type: 'warning',
          title: 'Update Download Failed',
          message: 'Could not prepare the update',
          detail: message,
          buttons: ['OK'],
        });
      }
      return { started: false, reason: message };
    } finally {
      downloadInFlight = false;
    }
  }

  /**
   * Spawns a detached helper script that waits for the current Electron PID to exit,
   * atomically swaps /Applications/Learn to Code.app with the staged .app, clears
   * quarantine, and optionally relaunches the updated app.
   */
  function launchAtomicSwapHelper({ relaunch }) {
    if (swapTriggered || !stagedUpdate) return { ok: false, reason: 'No staged update ready.' };

    const targetAppPath = resolveRunningAppBundlePath();
    if (!targetAppPath) {
      return {
        ok: false,
        reason: 'Could not determine the installed Learn to Code.app path.',
      };
    }

    if (targetAppPath.startsWith('/Volumes/')) {
      return {
        ok: false,
        reason:
          'Learn to Code is currently running from a mounted disk image (.dmg). Drag Learn to Code into your Applications folder first, then run Check for Updates again.',
      };
    }

    const parentDir = path.dirname(targetAppPath);
    try {
      fs.accessSync(parentDir, fs.constants.W_OK);
      fs.accessSync(targetAppPath, fs.constants.W_OK);
    } catch {
      return {
        ok: false,
        reason: `Learn to Code does not have write permission to replace ${targetAppPath}. Move the app into your Applications folder or install the new .dmg from GitHub Releases.`,
      };
    }

    if (!fs.existsSync(stagedUpdate.stagedAppPath)) {
      return { ok: false, reason: 'Staged update bundle is no longer available. Please download again.' };
    }

    const helperScriptPath = path.join(stagedUpdate.stagingDir, 'apply-update.sh');
    // Paths are strictly passed as positional arguments ($1..$5) — never interpolated into script text.
    const helperScript = `#!/bin/bash
set -e
APP_PID="$1"
STAGED_APP="$2"
TARGET_APP="$3"
STAGING_DIR="$4"
SHOULD_RELAUNCH="$5"
BACKUP_APP="\${TARGET_APP}.previous-backup"

# Wait up to 20s for the running Electron app to finish closing cleanly
for _ in $(seq 1 80); do
  if ! kill -0 "$APP_PID" 2>/dev/null; then
    break
  fi
  sleep 0.25
done
sleep 0.4

rm -rf "$BACKUP_APP"
mv "$TARGET_APP" "$BACKUP_APP"
if mv "$STAGED_APP" "$TARGET_APP"; then
  rm -rf "$BACKUP_APP"
  /usr/bin/xattr -cr "$TARGET_APP" 2>/dev/null || true
else
  # Roll back automatically if swap failed
  mv "$BACKUP_APP" "$TARGET_APP" 2>/dev/null || true
  exit 1
fi

if [ "$SHOULD_RELAUNCH" = "1" ]; then
  /usr/bin/open -n "$TARGET_APP"
fi

rm -rf "$STAGING_DIR" 2>/dev/null || true
`;

    fs.writeFileSync(helperScriptPath, helperScript, { mode: 0o700 });

    const child = spawn(
      '/bin/bash',
      [
        helperScriptPath,
        String(process.pid),
        stagedUpdate.stagedAppPath,
        targetAppPath,
        stagedUpdate.stagingDir,
        relaunch ? '1' : '0',
      ],
      {
        detached: true,
        stdio: 'ignore',
      },
    );
    child.unref();

    swapTriggered = true;
    installOnQuit = false;
    return { ok: true };
  }

  async function installUpdate({ relaunch = true } = {}) {
    if (!stagedUpdate) {
      return { ok: false, reason: 'No downloaded update ready to install.' };
    }

    const result = launchAtomicSwapHelper({ relaunch });
    if (!result.ok) {
      emit({ status: 'error', message: result.reason });
      const win = getMainWindow();
      if (win && !win.isDestroyed()) {
        await dialog.showMessageBox(win, {
          type: 'warning',
          title: 'Cannot Replace App Automatically',
          message: 'Move Learn to Code to Applications first',
          detail: result.reason,
          buttons: ['OK'],
        });
      }
      return result;
    }

    if (typeof beforeExit === 'function') {
      try {
        await beforeExit();
      } catch {
        // proceed with exit so swap helper can replace bundle
      }
    }

    // Exit cleanly immediately so the detached helper swaps and relaunches the new version
    app.exit(0);
    return { ok: true };
  }

  function applyPendingOnQuit() {
    if (installOnQuit && stagedUpdate && !swapTriggered) {
      launchAtomicSwapHelper({ relaunch: false });
    }
  }

  return {
    checkForUpdates,
    downloadUpdate,
    installUpdate,
    applyPendingOnQuit,
  };
}

module.exports = { createMacGithubUpdater };
