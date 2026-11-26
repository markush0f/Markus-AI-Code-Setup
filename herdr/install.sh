#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")" && pwd)"
python3 "$root/install_editor.py" "$@"
bash "$root/install-browser.sh"
bash "$root/install-gitview.sh"
printf '\nHerdr App listo: editor, Terminal Browser y GitView instalados.\n'
