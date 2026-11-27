#!/usr/bin/env bash
set -euo pipefail

agent="${1:?Uso: install_rtk.sh pi|antigravity}"
case "$agent" in
  pi|antigravity) ;;
  *) printf 'Agente no compatible: %s\n' "$agent" >&2; exit 2 ;;
esac

export PATH="$HOME/.local/bin:$PATH"
rtk_bin="${RTK_BIN:-$(command -v rtk || true)}"
if [[ -z "$rtk_bin" ]]; then
  command -v curl >/dev/null 2>&1 || { printf 'Error: falta curl para instalar RTK.\n' >&2; exit 1; }
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL --retry 2 --max-time 60 https://raw.githubusercontent.com/rtk-ai/rtk/master/install.sh -o "$tmp/install.sh"
  RTK_INSTALL_DIR="$HOME/.local/bin" sh "$tmp/install.sh"
  rtk_bin="$HOME/.local/bin/rtk"
fi

"$rtk_bin" --version
"$rtk_bin" gain >/dev/null || {
  printf 'Error: el ejecutable rtk no es Rust Token Killer (rtk gain falló).\n' >&2
  exit 1
}

case "$agent" in
  pi) "$rtk_bin" init --agent pi --global ;;
  antigravity) "$rtk_bin" init -g --agent antigravity ;;
esac
printf 'RTK integrado globalmente con %s.\n' "$agent"
