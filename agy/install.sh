#!/usr/bin/env bash
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
config_dir="${AGY_CONFIG_DIR:-$HOME/.gemini/config}"
mkdir -p "$config_dir"
bash "$root/../shared/install_ponytail.sh"
bash "$root/../shared/install_rtk.sh" antigravity
python3 "$root/../shared/install_mcp_config.py" "$root/../.agents/mcp_config.json" "$config_dir/mcp_config.json"

python3 - "$root" "$config_dir" <<'PY'
import json, os, shutil, sys, tempfile
from pathlib import Path

root, config_dir = map(Path, sys.argv[1:])
repo = root.parent
home = Path.home()
config_dir.mkdir(parents=True, exist_ok=True)

skill_roots = [
    home / '.agents/skills',
    Path(os.environ.get('PONYTAIL_DIR', repo / 'shared/vendor/ponytail')) / 'skills',
    repo / '.agents/skills',
]
skills = sorted({str(skill.resolve()) for folder in skill_roots if folder.is_dir() for skill in folder.iterdir() if (skill / 'SKILL.md').is_file()})
obsolete = {
    str((home / '.pi/agent/npm/node_modules/pi-subagents/skills' / name).resolve())
    for name in ('pi-subagents', 'council-mode')
} | {
    str((home / '.pi/agent/git/github.com/DietrichGebert/ponytail/skills' / name).resolve())
    for name in ('ponytail', 'ponytail-audit', 'ponytail-debt', 'ponytail-gain', 'ponytail-help', 'ponytail-review')
} | {
    str((root / 'skills' / name).resolve())
    for name in ('agent-delegation', 'advisor-council')
}


def update(path, transform):
    current = json.loads(path.read_text()) if path.exists() and path.stat().st_size else {}
    updated = transform(json.loads(json.dumps(current)))
    if updated == current:
        print(f'Ya configurado: {path}')
        return
    if path.exists() and path.stat().st_size:
        shutil.copy2(path, path.with_name(path.name + '.bak'))
    fd, temp = tempfile.mkstemp(dir=path.parent, prefix=path.name + '.')
    with os.fdopen(fd, 'w') as stream:
        json.dump(updated, stream, ensure_ascii=False, indent=2)
        stream.write('\n')
    os.replace(temp, path)
    print(f'Configurado: {path}')


def merge_skills(current):
    entries = current.setdefault('entries', [])
    roots = {str(path) for path in skill_roots}
    entries[:] = [entry for entry in entries if not isinstance(entry, dict) or (entry.get('path') not in roots | obsolete and '/shared/vendor/ponytail/skills/' not in str(entry.get('path', '')))]
    present = {entry.get('path') for entry in entries if isinstance(entry, dict)}
    entries.extend({'path': path} for path in skills if path not in present)
    return current


update(config_dir / 'skills.json', merge_skills)
PY
printf '\nAntigravity ya puede leer los MCPs configurados y las skills compartidas.\n'
printf 'Autentícate en Recraft desde Antigravity si te lo solicita.\n'
printf 'Las instrucciones de delegación y consejo usan equivalentes seguros para Antigravity.\n'
