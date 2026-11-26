#!/usr/bin/env bash
set -euo pipefail

for dependency in herdr-app curl; do
  command -v "$dependency" >/dev/null 2>&1 || { printf 'Error: falta %s.\n' "$dependency" >&2; exit 1; }
done
herdr-app status >/dev/null
staging="$(mktemp -d)"
trap 'rm -rf "$staging"' EXIT

if ! command -v shasum >/dev/null 2>&1; then
  command -v sha256sum >/dev/null 2>&1 || { printf 'Error: falta shasum o sha256sum.\n' >&2; exit 1; }
  mkdir "$staging/bin"
  printf '%s\n' '#!/bin/sh' '[ "${1:-}" = -a ] && [ "${2:-}" = 256 ] || exit 2' 'shift 2' 'exec sha256sum "$@"' > "$staging/bin/shasum"
  chmod +x "$staging/bin/shasum"
  export PATH="$staging/bin:$PATH"
fi

curl -fsSL https://raw.githubusercontent.com/ChmaraX/herdr-gitview/v0.6.0/install.sh -o "$staging/install-gitview.sh"
sh "$staging/install-gitview.sh" --app --version v0.6.0 "$@"
