#!/usr/bin/env bash
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
config_dir="${AGY_CONFIG_DIR:-$HOME/.gemini/config}"
mkdir -p "$config_dir"
bash "$root/../shared/install_ponytail.sh"
bash "$root/../shared/install_caveman.sh"
bash "$root/../shared/install_codegraph.sh"
bash "$root/../shared/install_rtk.sh" antigravity
python3 "$root/../shared/install_mcp_config.py" "$root/../.agents/mcp_config.json" "$config_dir/mcp_config.json"

python3 - "$root" "$config_dir" <<'PY'
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

root, config_dir = map(Path, sys.argv[1:])
repo = root.parent
home = Path.home()
config_dir.mkdir(parents=True, exist_ok=True)

ponytail_dir = Path(os.environ.get('PONYTAIL_DIR', repo / 'shared/vendor/ponytail'))
caveman_dir = Path(os.environ.get('CAVEMAN_DIR', repo / 'shared/vendor/caveman'))
caveman_skill_names = (
    'caveman', 'ultracave', 'megacave', 'caveman-commit', 'caveman-review',
    'caveman-help', 'caveman-stats', 'caveman-compress', 'cavecrew',
)

agy_bin = os.environ.get('AGY_BIN') or shutil.which('agy')


def install_agy_plugin(name, description, rule_file, skill_dirs):
    if not (agy_bin and rule_file.is_file()):
        return False
    with tempfile.TemporaryDirectory(prefix=f'{name}-agy-') as staging:
        plugin_dir = Path(staging) / name
        (plugin_dir / 'rules').mkdir(parents=True)
        (plugin_dir / 'plugin.json').write_text(json.dumps({
            'name': name,
            'description': description,
        }, indent=2) + '\n')
        shutil.copy2(rule_file, plugin_dir / 'rules/AGENTS.md')
        for src_skill in skill_dirs:
            if (src_skill / 'SKILL.md').is_file():
                shutil.copytree(src_skill, plugin_dir / 'skills' / src_skill.name)
        subprocess.run([agy_bin, 'plugin', 'install', str(plugin_dir)], check=True)
        print(f'Plugin {name} instalado en Antigravity (skills + regla siempre activa).')
        return True


ponytail_skill_dirs = sorted(
    skill for skill in (ponytail_dir / 'skills').iterdir()
    if skill.is_dir() and (skill / 'SKILL.md').is_file()
) if (ponytail_dir / 'skills').is_dir() else []
caveman_skill_dirs = [caveman_dir / 'skills' / name for name in caveman_skill_names]

ponytail_plugin_installed = install_agy_plugin(
    'ponytail',
    'Ponytail: lazy senior dev mode, smallest complete change',
    ponytail_dir / 'AGENTS.md',
    ponytail_skill_dirs,
)
caveman_plugin_installed = install_agy_plugin(
    'caveman',
    'Caveman: terse replies, every technical fact kept',
    caveman_dir / 'src/rules/caveman-activate.md',
    caveman_skill_dirs,
)

skill_roots = [
    home / '.agents/skills',
    repo / '.agents/skills',
]
if not ponytail_plugin_installed:
    skill_roots.append(ponytail_dir / 'skills')
skills = sorted({str(skill.resolve()) for folder in skill_roots if folder.is_dir() for skill in folder.iterdir() if (skill / 'SKILL.md').is_file()})
if not caveman_plugin_installed:
    for skill in caveman_skill_dirs:
        if (skill / 'SKILL.md').is_file():
            skills.append(str(skill.resolve()))
    skills = sorted(set(skills))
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
    entries[:] = [
        entry for entry in entries
        if not isinstance(entry, dict) or (
            entry.get('path') not in roots | obsolete
            and '/shared/vendor/ponytail/skills/' not in str(entry.get('path', ''))
            and '/shared/vendor/caveman/skills/' not in str(entry.get('path', ''))
        )
    ]
    present = {entry.get('path') for entry in entries if isinstance(entry, dict)}
    entries.extend({'path': path} for path in skills if path not in present)
    return current


update(config_dir / 'skills.json', merge_skills)
PY
printf '\nAntigravity ya puede leer los MCPs configurados y las skills compartidas.\n'
printf 'Autentícate en Recraft desde Antigravity si te lo solicita.\n'
printf 'Las instrucciones de delegación y consejo usan equivalentes seguros para Antigravity.\n'
