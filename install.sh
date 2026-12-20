#!/usr/bin/env bash
# Build, install, and reload the sunrise-sunset GNOME Shell extension.
# Run from the repo directory (or copy the repo to the host first).

set -euo pipefail

UUID="sunrise-sunset@mutex.io"
REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
ZIP="${REPO_DIR}/dist/${UUID}.zip"

echo "==> Building extension package"
cd "${REPO_DIR}"
make ci

if [ ! -f "${ZIP}" ]; then
    echo "ERROR: package not found at ${ZIP}" >&2
    exit 1
fi

echo "==> Installing extension (--force overwrites existing install)"
if command -v gnome-extensions >/dev/null 2>&1; then
    gnome-extensions install --force "${ZIP}"
else
    echo "ERROR: gnome-extensions not found" >&2
    exit 1
fi

echo "==> Reloading extension"
gnome-extensions disable "${UUID}" 2>/dev/null || true
sleep 1
gnome-extensions enable "${UUID}"

echo "==> Verifying installed files"
INSTALL_DIR="${XDG_DATA_HOME:-${HOME}/.local/share}/gnome-shell/extensions/${UUID}"
for f in metadata.json extension.js prefs.js stylesheet.css; do
    if ! cmp -s "${REPO_DIR}/${UUID}/${f}" "${INSTALL_DIR}/${f}"; then
        echo "WARNING: installed ${f} differs from the repo copy" >&2
    fi
done

echo "==> Extension status"
gnome-extensions info "${UUID}"
echo
echo "Installed. Restart GNOME Shell to load JS/layout changes:"
echo "  X11:     Alt+F2, type 'r', press Enter"
echo "  Wayland: log out and back in"
