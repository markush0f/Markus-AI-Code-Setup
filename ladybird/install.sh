#!/usr/bin/env bash
set -euo pipefail

case "$(uname -m)" in
  x86_64) arch=amd64 ;;
  aarch64|arm64) arch=arm64 ;;
  *) printf 'Arquitectura no compatible: %s\n' "$(uname -m)" >&2; exit 1 ;;
esac

. /etc/os-release
if [[ "${ID:-}" != ubuntu && "${ID_LIKE:-}" != *ubuntu* ]] ||
   [[ "${VERSION_ID:-}" != 24.04 ]]; then
  printf 'Este instalador requiere Ubuntu 24.04 o una distribución derivada compatible.\n' >&2
  exit 1
fi

if pgrep -x Ladybird >/dev/null 2>&1; then
  printf 'Cierra Ladybird antes de instalar o actualizarlo.\n' >&2
  exit 1
fi

root="$(cd "$(dirname "$0")" && pwd)"
profile="${XDG_CONFIG_HOME:-$HOME/.config}/Ladybird/Profiles/default"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

python3 - "$arch" "$tmp/package.json" <<'PY'
import json, sys, urllib.request
arch, path = sys.argv[1:]
with urllib.request.urlopen('https://download.ladybird.org/releases.json', timeout=30) as response:
    releases = json.load(response)['releases']
for release in releases:
    for item in release.get('downloads', []):
        if item.get('platform') == 'Linux' and item.get('architecture') == arch and f'ubuntu24.04_{arch}.deb' in item.get('name', ''):
            if not item['url'].startswith('https://apt.ladybird.org/') or len(item.get('sha256', '')) != 64:
                raise SystemExit('Metadatos de descarga oficiales no válidos.')
            json.dump(item, open(path, 'w'))
            raise SystemExit(0)
raise SystemExit('No hay un paquete oficial de Ladybird para Ubuntu 24.04 y esta arquitectura.')
PY

readarray -t package < <(python3 - "$tmp/package.json" <<'PY'
import json, sys
item=json.load(open(sys.argv[1]))
print(item['url'])
print(item['sha256'])
print(item['name'])
PY
)
curl -fL --retry 2 --max-time 300 -o "$tmp/${package[2]}" "${package[0]}"
echo "${package[1]}  $tmp/${package[2]}" | sha256sum -c -
sudo apt-get install -y "$tmp/${package[2]}"

mkdir -p "$profile"
python3 - "$profile/Settings.json" "$root/config.json" <<'PY'
import json, os, shutil, sys, tempfile
from pathlib import Path
settings, overlay = map(Path, sys.argv[1:])
current = json.loads(settings.read_text()) if settings.exists() else {}
if settings.exists():
    shutil.copy2(settings, settings.with_suffix('.json.bak'))
for key, value in json.loads(overlay.read_text()).items():
    if isinstance(value, dict):
        current.setdefault(key, {}).update(value)
    else:
        current[key] = value
fd, temp = tempfile.mkstemp(dir=settings.parent, prefix='Settings.json.')
with os.fdopen(fd, 'w') as stream:
    json.dump(current, stream, ensure_ascii=False, separators=(',', ':'))
    stream.write('\n')
os.replace(temp, settings)
PY
python3 "$root/merge_bookmarks.py" "$profile/Bookmarks.json" "$root/Bookmarks.json"
printf 'Ladybird instalado; barra de marcadores activada.\n'
