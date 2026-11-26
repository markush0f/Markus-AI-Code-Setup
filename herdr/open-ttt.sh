#!/usr/bin/env bash
set -euo pipefail

if [[ $# -gt 1 ]]; then
  printf 'Uso: %s [carpeta]\n' "$0" >&2
  exit 1
fi
for dependency in herdr-app python3; do
  command -v "$dependency" >/dev/null 2>&1 || { printf 'Error: falta %s.\n' "$dependency" >&2; exit 1; }
done
ttt="$(command -v ttt || true)"
ttt="${ttt:-${XDG_BIN_HOME:-$HOME/.local/bin}/ttt}"
[[ -x "$ttt" ]] || { printf 'Error: instala TTT con herdr/install-ttt.sh.\n' >&2; exit 1; }

args="$(python3 - "$ttt" "${1:-$PWD}" <<'PY'
import json
import sys
from pathlib import Path

folder = Path(sys.argv[2]).resolve()
if not folder.is_dir():
    sys.exit(f'Error: no es una carpeta: {folder}')
print(json.dumps({'place': 'right', 'folder': str(folder),
                  'argv': [sys.argv[1], '--new-window', str(folder)]}))
PY
)"
exec herdr-app do terminal.open "$args"
