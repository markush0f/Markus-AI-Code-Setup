#!/usr/bin/env bash
set -euo pipefail

for dependency in pi python3 git; do
  if ! command -v "$dependency" >/dev/null 2>&1; then
    printf 'Error: falta %s en el PATH.\n' "$dependency" >&2
    exit 1
  fi
done

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
bash "$root/shared/install_ponytail.sh"
bash "$root/shared/install_caveman.sh"
ponytail="${PONYTAIL_DIR:-$root/shared/vendor/ponytail}"
agent_dir="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"
extensions=(
  npm:pi-mcp-adapter
  npm:pi-web-access
  npm:pi-subagents
  npm:pi-mcp-extension
  npm:@langfuse/pi-observability-plugin
  "$(cd "$(dirname "$0")/questions" && pwd)"
  "$(cd "$(dirname "$0")/permissions" && pwd)"
  "$(cd "$(dirname "$0")/caveman" && pwd)"
  npm:@juicesharp/rpiv-todo
  npm:@hank-warren/pi-plan-mode
  "$ponytail"
)

# Instala las extensiones en la configuración personal de pi.
for extension in "${extensions[@]}"; do
  printf 'Instalando %s...\n' "$extension"
  pi install "$extension"
done

legacy_packages="$(python3 - "$agent_dir/settings.json" <<'PY'
import json, sys
from pathlib import Path
path = Path(sys.argv[1])
if path.exists():
    for item in json.loads(path.read_text()).get('packages', []):
        source = item if isinstance(item, str) else item.get('source', '') if isinstance(item, dict) else ''
        if source.startswith('git:github.com/DietrichGebert/ponytail@'):
            print(source)
PY
)"
while IFS= read -r legacy; do
  [[ -z "$legacy" ]] || pi remove "$legacy" --no-approve
done <<< "$legacy_packages"

printf 'Se instalaron correctamente %s extensiones.\n' "${#extensions[@]}"
