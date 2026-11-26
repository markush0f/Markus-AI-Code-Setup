#!/usr/bin/env bash
set -euo pipefail

if ! command -v pi >/dev/null 2>&1; then
  printf 'Error: pi no está instalado o no se encuentra en el PATH.\n' >&2
  exit 1
fi

extensions=(
  npm:pi-mcp-adapter
  npm:pi-web-access
  npm:pi-subagents
  npm:pi-mcp-extension
  npm:@langfuse/pi-observability-plugin
  "$(cd "$(dirname "$0")/questions" && pwd)"
  "$(cd "$(dirname "$0")/permissions" && pwd)"
  npm:@juicesharp/rpiv-todo
  npm:@hank-warren/pi-plan-mode
  git:github.com/DietrichGebert/ponytail@ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10
)

# Instala las extensiones en la configuración personal de pi.
for extension in "${extensions[@]}"; do
  printf 'Instalando %s...\n' "$extension"
  pi install "$extension"
done

printf 'Se instalaron correctamente %s extensiones.\n' "${#extensions[@]}"
