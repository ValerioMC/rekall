#!/usr/bin/env bash
#   scripts/macos-install.sh [path/to/Rekall.app|path/to/Rekall.dmg]
set -euo pipefail

if [ "$(uname -s)" != "Darwin" ]; then
    echo "This installer only runs on macOS." >&2
    exit 1
fi

cd "$(dirname "$0")/.."

resolve_install_source() {
    local source="${1:-}"
    if [[ "$source" == *.app ]]; then
        if [ ! -d "$source" ]; then
            echo "App bundle not found: $source" >&2
            return 1
        fi
        printf '%s\n' "$source"
        return
    fi
    source="${source:-$(ls -t target/release/bundle/dmg/*.dmg 2>/dev/null | head -1 || true)}"
    if [ ! -f "$source" ]; then
        echo "No disk image under target/release/bundle/dmg. Run 'make dmg' first." >&2
        return 1
    fi
    printf '%s\n' "$source"
}

SOURCE="$(resolve_install_source "${1:-}")"

if pgrep -xq rekall-desktop || pgrep -xq Rekall; then
    echo "==> Quitting the running Rekall"
    osascript -e 'quit app "Rekall"' >/dev/null 2>&1 || true
    for _ in $(seq 1 40); do
        { pgrep -xq rekall-desktop || pgrep -xq Rekall; } || break
        sleep 0.25
    done
fi

# Every volume a Rekall disk image was mounted on earlier ("Rekall", "Rekall 1", ...).
for volume in /Volumes/Rekall*; do
    [ -d "$volume/Rekall.app" ] || continue
    echo "==> Ejecting $volume"
    hdiutil detach "$volume" -quiet || hdiutil detach "$volume" -force -quiet || true
done

APP="$SOURCE"
MOUNT=""
if [[ "$SOURCE" != *.app ]]; then
    echo "==> Mounting $(basename "$SOURCE")"
    MOUNT="$(hdiutil attach -noverify -noautoopen "$SOURCE" | awk -F'\t' '/\/Volumes\// { print $NF }' | tail -1)"
    if [ -z "$MOUNT" ] || [ ! -d "$MOUNT/Rekall.app" ]; then
        echo "The disk image mounted, but no Rekall.app was found on it." >&2
        exit 1
    fi
    APP="$MOUNT/Rekall.app"
fi

echo "==> Installing into /Applications"
rm -rf /Applications/Rekall.app
cp -R "$APP" /Applications/Rekall.app
xattr -dr com.apple.quarantine /Applications/Rekall.app 2>/dev/null || true

if [ -n "$MOUNT" ]; then
    echo "==> Ejecting $MOUNT"
    hdiutil detach "$MOUNT" -quiet || hdiutil detach "$MOUNT" -force -quiet || true
fi

echo
echo "    Installed at /Applications/Rekall.app"
