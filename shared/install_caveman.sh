#!/usr/bin/env bash
set -euo pipefail

repo="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
source_url="${CAVEMAN_REPOSITORY:-https://github.com/JuliusBrussee/caveman.git}"
commit="${CAVEMAN_COMMIT:-e74a11ccdb38b98d15c9f9545787c907dd15f0ab}"
destination="${CAVEMAN_DIR:-$repo/shared/vendor/caveman}"

command -v git >/dev/null 2>&1 || { printf 'Error: falta git para descargar Caveman.\n' >&2; exit 1; }

if [[ -e "$destination" ]]; then
  if [[ ! -d "$destination/.git" ]]; then
    printf 'Error: %s existe y no es el checkout gestionado de Caveman.\n' "$destination" >&2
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
if [[ "$(git -C "$destination" rev-parse HEAD 2>/dev/null || true)" != "$commit" || ! -f "$destination/skills/caveman/SKILL.md" ]]; then
  git -C "$destination" fetch --depth 1 origin "$commit"
  git -C "$destination" checkout --detach "$commit"
fi
[[ "$(git -C "$destination" rev-parse HEAD)" == "$commit" ]] || {
  printf 'Error: no se pudo fijar Caveman al commit %s.\n' "$commit" >&2; exit 1;
}
[[ -f "$destination/skills/caveman/SKILL.md" && -f "$destination/src/rules/caveman-activate.md" ]] || {
  printf 'Error: el checkout no parece un repositorio Caveman válido.\n' >&2; exit 1;
}
printf 'Caveman disponible desde el setup: %s (%s).\n' "$destination" "$commit"
