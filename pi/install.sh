#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

for dependency in pi node npx git; do
  if ! command -v "$dependency" >/dev/null 2>&1; then
    printf 'Error: %s debe estar instalado y disponible en el PATH.\n' "$dependency" >&2
    exit 1
  fi
done

node -e '
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 19)) {
  console.error("Error: se requiere Node.js 22.19 o superior.");
  process.exit(1);
}
'

bash "$SCRIPT_DIR/../shared/install_rtk.sh" pi
bash "$SCRIPT_DIR/extensions/install.sh"
bash "$SCRIPT_DIR/mcps/install.sh"
bash "$SCRIPT_DIR/themes/minimal/install-theme.sh"

# Evita dos copias de la misma política. La extensión versionada queda instalada arriba.
agent_dir="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"
legacy="$agent_dir/extensions/intermediate-permissions.ts"
if [[ -f "$legacy" ]]; then
  mv "$legacy" "$legacy.disabled"
fi

printf '\nInstalación completa: RTK, extensiones, MCPs y tema. Abre pi o ejecuta /reload.\n'
