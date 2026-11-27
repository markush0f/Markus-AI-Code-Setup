#!/usr/bin/env bash
set -euo pipefail

for dependency in pi npx python3; do
  if ! command -v "$dependency" >/dev/null 2>&1; then
    printf 'Error: falta %s en el PATH.\n' "$dependency" >&2
    exit 1
  fi
done

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
agent_dir="${PI_CODING_AGENT_DIR:-$HOME/.pi/agent}"
bash "$root/shared/install_codegraph.sh"
python3 "$root/shared/install_mcp_config.py" "$root/.agents/mcp_config.json" "$agent_dir/mcp.json"

printf 'Descargando @playwright/mcp...\n'
npx -y -p @playwright/mcp@latest node -e 'process.exit(0)'
printf 'MCPs compartidos configurados para Pi.\n'
