#!/usr/bin/env bash
set -euo pipefail

for dependency in herdr-app python3; do
  if ! command -v "$dependency" >/dev/null 2>&1; then
    printf 'Error: falta %s en el PATH. Este instalador es para Herdr App, no Herdr TUI.\n' "$dependency" >&2
    exit 1
  fi
done

case "$(uname -s)" in
  Linux|Darwin) ;;
  *) printf 'Error: solo se admite Linux o macOS.\n' >&2; exit 1 ;;
esac

root="$(cd "$(dirname "$0")" && pwd)"
app_home="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
destination="$app_home/mods/code-setup-terminal-browser"
bin_home="${XDG_BIN_HOME:-$HOME/.local/bin}"
browser="$(command -v terminal-browser || true)"
browser="${browser:-$bin_home/terminal-browser}"
staging="$(mktemp -d)"
trap 'rm -rf "$staging"' EXIT
mkdir "$staging/mod"
cp "$root/mods/terminal-browser/main.js" "$staging/mod/main.js"
python3 - "$root/mods/terminal-browser/mod.json" "$staging/mod/mod.json" "$browser" <<'PY'
import json
import sys
from pathlib import Path

source, target, browser = sys.argv[1:]
manifest = json.loads(Path(source).read_text())
manifest['palette'][0]['args']['argv'][0] = browser
Path(target).write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
PY

# No sustituir mods existentes ni sus personalizaciones, tampoco enlaces.
if [[ -e "$destination" || -L "$destination" ]]; then
  if [[ -L "$destination" ]] ||
     ! cmp -s "$staging/mod/main.js" "$destination/main.js" ||
     ! cmp -s "$staging/mod/mod.json" "$destination/mod.json"; then
    printf 'Error: %s ya existe y es diferente; no se ha sobrescrito.\n' "$destination" >&2
    exit 1
  fi
fi
herdr-app check "$staging/mod"

if [[ ! -x "$browser" ]]; then
  command -v curl >/dev/null 2>&1 || { printf 'Error: falta curl.\n' >&2; exit 1; }
  printf 'Descargando y ejecutando el instalador oficial de terminal-browser...\n'
  curl -fsSL https://terminal-browser.sh/install -o "$staging/install-browser.sh"
  # Evita el asistente interactivo y cambios extra en integraciones de agentes.
  TERMINAL_BROWSER_SKIP_SETUP=1 bash "$staging/install-browser.sh"
  [[ -x "$browser" ]] || { printf 'Error: no se encontró el ejecutable en %s.\n' "$browser" >&2; exit 1; }
fi

if [[ ! -d "$destination" ]]; then
  mkdir -p "$destination"
  cp "$staging/mod/main.js" "$staging/mod/mod.json" "$destination/"
fi
printf 'Instalado: %s\nAbre la paleta de Herdr y busca "Terminal Browser: abrir a la derecha".\n' "$destination"
