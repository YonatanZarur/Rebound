#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
DEST="${1:-$PWD/Rebound.app}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$DEST/Contents/MacOS" "$DEST/Contents/Resources/Web" "$TMP/Rebound.iconset"
if [[ -f Rebound.icns ]]; then
  cp Rebound.icns "$DEST/Contents/Resources/"
else
  swiftc -module-cache-path "$TMP/modules" icon.swift -o "$TMP/icon"
  "$TMP/icon" "$TMP/Rebound.iconset"
  iconutil -c icns "$TMP/Rebound.iconset" -o "$DEST/Contents/Resources/Rebound.icns"
fi
cp Info.plist "$DEST/Contents/"
cp Web/* "$DEST/Contents/Resources/Web/"
swiftc -module-cache-path "$TMP/modules" -target arm64-apple-macosx13.0 -O main.swift -o "$DEST/Contents/MacOS/Rebound"
xattr -d com.apple.FinderInfo "$DEST" 2>/dev/null || true
codesign --force --sign - "$DEST"
codesign --verify --strict "$DEST"
