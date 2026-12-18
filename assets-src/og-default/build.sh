#!/bin/sh
# Renders og-default.html (headless Chrome) → apps/web/public/og-default.jpg (1200×630 JPEG). Run from the repo root.
set -e
ROOT="$(pwd -W 2>/dev/null || pwd)" # Chrome on Windows needs D:/… paths
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --window-size=1200,630 \
  --screenshot="$ROOT/assets-src/og-default/og-default.png" "file:///$ROOT/assets-src/og-default/og-default.html"
ffmpeg -y -loglevel error -i assets-src/og-default/og-default.png -q:v 4 apps/web/public/og-default.jpg
rm assets-src/og-default/og-default.png
