#!/usr/bin/env bash
set -euo pipefail

repo="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
source_url="${PONYTAIL_REPOSITORY:-https://github.com/DietrichGebert/ponytail.git}"
commit="${PONYTAIL_COMMIT:-ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10}"
destination="${PONYTAIL_DIR:-$repo/shared/vendor/ponytail}"

command -v git >/dev/null 2>&1 || { printf 'Error: falta git para descargar Ponytail.\n' >&2; exit 1; }

if [[ -e "$destination" ]]; then
  if [[ ! -d "$destination/.git" ]]; then
    printf 'Error: %s existe y no es el checkout gestionado de Ponytail.\n' "$destination" >&2
    exit 1
  fi
  if [[ -n "$(git -C "$destination" status --porcelain)" ]]; then
    printf 'Error: %s tiene cambios locales; no se modificó.\n' "$destination" >&2
    exit 1
  fi
else
  mkdir -p "$(dirname "$destination")"
  git clone --no-checkout "$source_url" "$destination"
fi

origin="$(git -C "$destination" remote get-url origin)"
if [[ "$origin" != "$source_url" ]]; then
  printf 'Error: el origen de %s no coincide con %s.\n' "$destination" "$source_url" >&2
  exit 1
fi
if [[ "$(git -C "$destination" rev-parse HEAD 2>/dev/null || true)" != "$commit" || ! -f "$destination/package.json" ]]; then
  git -C "$destination" fetch --depth 1 origin "$commit"
  git -C "$destination" checkout --detach "$commit"
fi
[[ "$(git -C "$destination" rev-parse HEAD)" == "$commit" ]] || {
  printf 'Error: no se pudo fijar Ponytail al commit %s.\n' "$commit" >&2; exit 1;
}
[[ -f "$destination/package.json" && -d "$destination/skills" && -d "$destination/pi-extension" ]] || {
  printf 'Error: el checkout no parece un paquete Ponytail válido.\n' >&2; exit 1;
}
printf 'Ponytail disponible desde el setup: %s (%s).\n' "$destination" "$commit"
