# Learn to Code — macOS `.dmg` & GitHub Auto-Update Guide

Configured for **`YungBenn80/Learn-to-Code`** with native macOS top-left menu bar updates (**`Learn to Code` → `Check for Updates…`**).

## Automatic `.dmg` Releases on GitHub
Every push to `main`, every `v*.*.*` tag, or any manual run of **Actions → Build & Publish macOS DMG** builds and publishes both Apple Silicon (`arm64`) and Intel (`x64`) `.dmg` + `.zip` files directly to **GitHub Releases**.

> **Note:** If you push from AI Studio and GitHub skips `.github/workflows/release-mac-dmg.yml` (due to GitHub's workflow permission rule), add it once via **Actions → set up a workflow yourself** and paste the contents of `.github/workflows/release-mac-dmg.yml`.

## Local Mac Build (Optional)
On your Mac (Node 22+):
```bash
npm install
npm run dist:mac
```
The installable `.dmg` appears in `release/`.
