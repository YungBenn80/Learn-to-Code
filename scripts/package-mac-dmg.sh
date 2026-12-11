#!/usr/bin/env bash
set -euo pipefail

# One-command local macOS .dmg packager for Learn to Code.
# Run this directly on your Mac to generate an installable .dmg in ./release/.

if [[ "$(uname -s)" != "Darwin" ]]; then
  echo "ERROR: Building a native macOS .dmg requires macOS (hdiutil)."
  echo "Run this script on your Mac, OR push a git tag (e.g. v1.0.0) to GitHub"
  echo "to trigger .github/workflows/release-mac-dmg.yml on macos-latest."
  exit 1
fi

echo "1/4 Generating 1024x1024 macOS app icon..."
node scripts/generate-mac-icon.mjs

echo "2/4 Installing dependencies if needed..."
if [[ ! -d node_modules ]]; then
  npm install --legacy-peer-deps
fi

echo "3/4 Building Learn to Code production bundle..."
npm run build

echo "4/4 Packaging native Apple Silicon (arm64) macOS .dmg + auto-update .zip..."
CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac dmg zip --arm64 --publish never

echo ""
echo "Done! Your installable macOS .dmg is ready in ./release/"
ls -lh release/*.dmg 2>/dev/null || true
