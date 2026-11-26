#!/usr/bin/env bash
set -euo pipefail

herdr_bin="$(command -v herdr || true)"
bin_home="${HERDR_INSTALL_DIR:-$HOME/.local/bin}"
herdr_bin="${herdr_bin:-$bin_home/herdr}"

if [[ ! -x "$herdr_bin" ]]; then
  command -v curl >/dev/null 2>&1 || { printf 'Error: falta curl.\n' >&2; exit 1; }
  staging="$(mktemp -d)"
  trap 'rm -rf "$staging"' EXIT
  curl -fsSL https://herdr.dev/install.sh -o "$staging/install-herdr.sh"
  HERDR_INSTALL_DIR="$bin_home" sh "$staging/install-herdr.sh"
  [[ -x "$herdr_bin" ]] || { printf 'Error: no se encontró Herdr TUI en %s.\n' "$herdr_bin" >&2; exit 1; }
fi

source='alexarthurs/herdr-sidebar/plugins/herdr-sidebar'
ref='v0.16.0'
installed="$("$herdr_bin" plugin list)"
if printf '%s\n' "$installed" | grep -q '^- herdr-sidebar '; then
  if ! printf '%s\n' "$installed" | grep -Fq "[github:$source@$ref]"; then
    printf 'Error: herdr-sidebar ya existe con otro origen o versión. No se ha sustituido.\n' >&2
    exit 1
  fi
  if printf '%s\n' "$installed" | grep -q '^- herdr-sidebar .* enabled \['; then
    printf 'herdr-sidebar ya está instalado y habilitado.\n'
  else
    # Habilitar uno desactivado requiere una sesión TUI en marcha.
    "$herdr_bin" plugin enable herdr-sidebar
  fi
else
  "$herdr_bin" plugin install --yes --ref "$ref" "$source"
fi

printf 'Plugin original herdr-sidebar %s instalado en Herdr TUI.\n' "$ref"
printf 'Ejecuta herdr en una terminal para usarlo. Herdr App no carga este plugin.\n'
