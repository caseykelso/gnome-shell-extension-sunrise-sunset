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

echo "==> Extension status"
gnome-extensions info "${UUID}"
echo
echo "Installed. If running under Wayland and the times still look stale, log out and back in once."
