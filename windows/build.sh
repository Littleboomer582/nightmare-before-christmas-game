#!/usr/bin/env bash
# Builds the Windows app from zombies.html:
#   windows/dist/DeadEndDepot.exe        one file, nothing to install: double-click to play
#   windows/dist/DeadEndDepot-Setup.exe  an installer (Start menu shortcut, uninstaller, and it fetches
#                                        the WebView2 runtime on the rare PC that lacks it)
# Needs Windows with Rust (MSVC), Node and Python; the GitHub workflow in .github/workflows/windows.yml
# runs it on a Windows runner.
#
#   windows/build.sh [version]
#
# The exes are not code-signed, so Windows SmartScreen asks once: More info -> Run anyway.
set -euo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(dirname "$HERE")
VERSION=${1:-1.0}
case $VERSION in *.*.*) ;; *) VERSION=$VERSION.0 ;; esac   # 2.13 -> 2.13.0
BUILD=${BUILD:-$HERE/build}
PY=${PYTHON:-python3}
CLI="npx --yes @tauri-apps/cli@2.13.1"
rm -rf "$BUILD"; mkdir -p "$BUILD/npm" "$HERE/dist"

# the game, offline: local fonts and three.js instead of Google Fonts and the CDN (same as Android and iOS)
( cd "$BUILD/npm"
  for pkg in @fontsource/creepster @fontsource/special-elite @fontsource/oswald @fontsource/teko three@0.128.0; do
    tgz=$(npm pack -q "$pkg" | tail -1); d=${tgz%.tgz}; mkdir -p "$d"; tar xzf "$tgz" -C "$d"
  done )
"$PY" "$ROOT/android/tools/apk.py" web "$ROOT/zombies.html" "$BUILD/npm" "$BUILD/web"

cd "$HERE"
# the icon, from the same art as the phone apps
$CLI icon "$ROOT/ios/icon-1024.png" -o src-tauri/icons
# the exe (the game is built into it) and the installer
$CLI build --config "{\"version\":\"$VERSION\"}" ${TAURI_ARGS:-}

cp src-tauri/target/release/dead-end-depot.exe dist/DeadEndDepot.exe
cp src-tauri/target/release/bundle/nsis/*-setup.exe dist/DeadEndDepot-Setup.exe
echo "built $HERE/dist/DeadEndDepot.exe ($(du -k dist/DeadEndDepot.exe | cut -f1) KB)" \
  "and DeadEndDepot-Setup.exe ($(du -k dist/DeadEndDepot-Setup.exe | cut -f1) KB), version $VERSION"
