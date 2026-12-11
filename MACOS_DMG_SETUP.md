# Learn to Code — macOS `.dmg` & GitHub Auto-Update Guide

Your app is packaged for macOS with **Electron**, **electron-builder**, and **direct GitHub Releases auto-updating** built right into the **macOS top-left menu bar (`Learn to Code` → `Check for Updates…`)**.

---

## 1. Connect your GitHub repository (once)

Open `package.json` and replace `YOUR_GITHUB_USERNAME` with your GitHub username (and repository name if different):

```json
"repository": {
  "type": "git",
  "url": "https://github.com/YOUR_GITHUB_USERNAME/learn-to-code.git"
}
```

---

## 2. Option A — Auto-build & publish `.dmg` via GitHub Actions (Recommended)

Because `.dmg` disk images require macOS (`hdiutil`), the included workflow `.github/workflows/release-mac-dmg.yml` runs on **`macos-latest`**, packages both Apple Silicon (`arm64`) and Intel (`x64`) `.dmg` + `.zip` files, and publishes them straight to **GitHub Releases**:

```bash
git add .
git commit -m "Release Learn to Code v1.0.0"
git tag v1.0.0
git push origin main --tags
```

- Download the ready-to-install `.dmg` from your repository's **Releases** page and drag **Learn to Code** into **Applications**.
- For future updates, bump `"version"` in `package.json` (e.g., `"1.0.1"`), push tag `v1.0.1`, and click **`Learn to Code → Check for Updates…`** in the macOS top-left menu bar — the app pulls, downloads, and installs the update directly from GitHub.

---

## 3. Option B — Build the `.dmg` locally on your Mac

Clone or download this project onto your Mac and run one command:

```bash
npm install
npm run dist:mac
```

(Or run `bash scripts/package-mac-dmg.sh`.)

Your installable `.dmg` appears in `release/` ready to double-click and drag into **Applications**.
