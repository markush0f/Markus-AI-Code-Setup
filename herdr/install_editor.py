#!/usr/bin/env python3
"""Install the pinned, original Herdr App editor without replacing personal mods."""
import copy
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

REPOSITORY = 'https://github.com/ReidenXerx/herdr-editor.git'
COMMIT = '9a6190a0d256bd292071ad493e3301dbff9a4721'
USAGE_REPOSITORY = 'https://github.com/jotafurtado/herdr-usage-limits.git'
USAGE_COMMIT = '4370f34896b6dd6753e2f13e7619b2d8cd979595'
QUOTA_VERSION = '0.1.69'
MODS = ('editor', 'files-editor', 'usage-limits')
GENERATED = {'gpui-kit.d.ts', 'herdr.d.ts', 'jsconfig.json'}


def command(*args):
    return subprocess.run(args, check=True, text=True, stdout=subprocess.PIPE).stdout


def editor_layout(original):
    result = copy.deepcopy(original)
    found = 0

    def visit(node):
        nonlocal found
        if not isinstance(node, dict):
            return
        if node.get('id') == 'files':
            content = node.get('content', {})
            if content.get('mod') not in ('files', 'files-editor'):
                raise ValueError('Files ya usa otro mod; no se ha sustituido.')
            content['mod'] = 'files-editor'
            found += 1
        for child in node.get('children', []):
            visit(child)

    visit(result)
    if found != 1:
        raise ValueError('El layout necesita un único bloque Files; no se ha modificado.')
    return result


def usage_layout(original):
    result = copy.deepcopy(original)
    found = 0

    def visit(node):
        nonlocal found
        if not isinstance(node, dict):
            return
        if node.get('id') == 'status':
            found += 1
            if node.get('type') != 'row':
                previous = copy.deepcopy(node)
                previous['id'] = 'status-main'
                previous['size'] = {'weight': 1}
                node.clear()
                node.update({'id': 'status', 'type': 'row', 'size': {'px': 28},
                             'resizable': False, 'children': [previous]})
            children = node.setdefault('children', [])
            if any(child.get('content', {}).get('mod') == 'usage-limits' for child in children):
                return
            if any(child.get('id') == 'status-usage-limits' for child in children):
                raise ValueError('status-usage-limits ya pertenece a otro bloque.')
            children.append({'id': 'status-usage-limits', 'type': 'block',
                             'content': {'mod': 'usage-limits'}, 'min': 240,
                             'size': {'weight': 2}})
            return
        for child in node.get('children', []):
            visit(child)

    visit(result)
    if found != 1:
        raise ValueError('El layout necesita un único bloque status para las cuotas.')
    return result


def ensure_quota_cli():
    binary_home = Path(os.environ.get('XDG_BIN_HOME', str(Path.home() / '.local/bin')))
    launcher = binary_home / 'quota-axi'
    if shutil.which('quota-axi') or launcher.is_file():
        return
    for dependency in ('node', 'npm'):
        if not shutil.which(dependency):
            raise ValueError(f'Falta {dependency}; las cuotas requieren Node.js 22.19+ y npm.')
    version = tuple(int(part) for part in command('node', '-p', 'process.versions.node').strip().split('.')[:2])
    if version < (22, 19):
        raise ValueError('quota-axi requiere Node.js 22.19 o superior.')
    prefix = Path(os.environ.get('XDG_DATA_HOME', str(Path.home() / '.local/share'))) / 'code-setup/quota-axi'
    target = prefix / 'node_modules/quota-axi/dist/bin/quota-axi.js'
    if launcher.is_symlink():
        raise ValueError(f'Existe un enlace roto en {launcher}; no se ha reemplazado.')
    prefix.mkdir(parents=True, exist_ok=True)
    command('npm', 'install', '--prefix', str(prefix), '--ignore-scripts', '--save-exact',
            '--no-audit', '--no-fund', f'quota-axi@{QUOTA_VERSION}')
    if not target.is_file():
        raise ValueError('npm no instaló el ejecutable de quota-axi.')
    binary_home.mkdir(parents=True, exist_ok=True)
    launcher.symlink_to(target)
    print(f'quota-axi {QUOTA_VERSION} instalado en el usuario, sin scripts de npm ni sudo.')


def merged_keys(original, additions):
    result = copy.deepcopy(original)
    for section, bindings in additions.items():
        current = result.setdefault(section, {})
        for key, action in bindings.items():
            if key in current and current[key] != action:
                print(f'Atajo conservado: {section} / {key} → {current[key]}')
            else:
                current[key] = action
    return result


def mod_files(folder):
    files = []
    for path in sorted(folder.rglob('*')):
        if path.is_symlink():
            raise ValueError(f'No se admiten enlaces en un mod: {path}')
        if path.is_file() and path.name not in GENERATED:
            files.append(path.relative_to(folder))
    return files


def check_destination(source, target):
    if target.is_symlink() or (target.exists() and not target.is_dir()):
        raise ValueError(f'Destino no seguro: {target}')
    if target.exists():
        for relative in mod_files(source):
            file = target / relative
            if file.is_symlink() or not file.is_file() or file.read_bytes() != (source / relative).read_bytes():
                raise ValueError(f'Mod existente diferente: {file}. No se ha sobrescrito.')


def save_json(path, original, value, backup):
    text = json.dumps(value, ensure_ascii=False, indent=2) + '\n'
    if original is not None and json.loads(original) == value:
        return
    if path.is_symlink() or (path.read_text() if path.exists() else None) != original:
        raise ValueError(f'{path} cambió durante la instalación; vuelve a intentarlo.')
    backup.mkdir(parents=True, exist_ok=True)
    if original is not None:
        (backup / path.name).write_text(original)
    with tempfile.NamedTemporaryFile(mode='w', dir=path.parent, delete=False) as staged:
        staged.write(text)
    os.replace(staged.name, path)


def enable_files(app_home):
    # Usar la API viva: shared.json lo escribe Herdr, no el instalador.
    with tempfile.TemporaryDirectory(prefix='code-setup-enable-files-', dir=app_home / 'mods') as folder:
        helper = Path(folder)
        (helper / 'mod.json').write_text('{"place":"none"}\n')
        (helper / 'main.js').write_text('''import { View, div } from "gpui-kit";
import { checking, shared, setShared, props, closeOverlay } from "herdr";
export default class EnableFiles extends View {
  init() {
    if (checking()) return;
    const panels = shared("workspace.panels") ?? ["files", "changes"];
    if (!panels.includes("files")) setShared("workspace.panels", [...panels, "files"]);
    setShared("code-setup.editor-setup", "__NONCE__");
    if (props().overlay) closeOverlay(props().overlay);
  }
  render() { return div(); }
}
'''.replace('__NONCE__', helper.name))
        command('herdr-app', 'check', str(helper))
        command('herdr-app', 'do', 'mod.open', json.dumps({'name': helper.name}))
        for _ in range(50):
            state = json.loads((app_home / 'shared.json').read_text())
            if state.get('code-setup.editor-setup') == helper.name:
                break
            time.sleep(0.1)
        else:
            raise RuntimeError('Herdr no confirmó la activación de Files.')
    command('herdr-app', 'do', 'layout.select', '{"stack":"panel-body","child":"files"}')
    command('herdr-app', 'do', 'layout.show', '{"id":"panel"}')


def install(source, app_home, status):
    name = status['layout']
    if Path(name).name != name or name in ('.', '..'):
        raise ValueError('Nombre de layout no válido.')
    layout_path = app_home / 'layouts' / f'{name}.json'
    layout_text = layout_path.read_text()
    layout = usage_layout(editor_layout(json.loads(layout_text)))
    keys_path = app_home / 'keys.json'
    keys_text = keys_path.read_text() if keys_path.exists() else None
    keys = merged_keys(json.loads(keys_text or '{}'), json.loads((source / 'keys.json').read_text()))
    installed_path = app_home / 'installed.json'
    shipped = json.loads(installed_path.read_text()) if installed_path.exists() else {}
    clone = f'layout:{name}' in shipped
    clone_name = f'{name}-editor'
    if clone and (app_home / 'layouts' / f'{clone_name}.json').exists():
        raise ValueError(f'El layout {clone_name} ya existe; no se ha sobrescrito.')

    mods_home = app_home / 'mods'
    mods_home.mkdir(exist_ok=True)
    for mod in MODS:
        check_destination(source / 'mods' / mod, mods_home / mod)

    # Preparar y validar ambos mods antes de cambiar nada visible.
    with tempfile.TemporaryDirectory(prefix='.code-setup-editor-', dir=mods_home) as folder:
        for mod in MODS:
            staged = Path(folder) / mod
            shutil.copytree(source / 'mods' / mod, staged, ignore=shutil.ignore_patterns(*GENERATED))
            command('herdr-app', 'check', str(staged))
        for mod in MODS:
            if not (mods_home / mod).exists():
                os.replace(Path(folder) / mod, mods_home / mod)

    if clone:
        command('herdr-app', 'do', 'layout.clone', json.dumps({'name': name, 'as': clone_name}))
        layout_path = app_home / 'layouts' / f'{clone_name}.json'
        layout_text = layout_path.read_text()
        layout = usage_layout(editor_layout(json.loads(layout_text)))
    backup = app_home / 'backups' / 'code-setup-editor' / datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    save_json(keys_path, keys_text, keys, backup)
    save_json(layout_path, layout_text, layout, backup)
    enable_files(app_home)
    final = json.loads(command('herdr-app', 'status'))
    if final.get('errors'):
        raise RuntimeError(f'Herdr informa de errores: {final["errors"]}')
    print(f'Editor nativo ({COMMIT[:12]}) y Usage Limits ({USAGE_COMMIT[:12]}) instalados. Ctrl+S guarda.')
    if backup.exists():
        print(f'Copias de seguridad: {backup}')


def main():
    for dependency in ('herdr-app', 'git'):
        if not shutil.which(dependency):
            raise ValueError(f'Falta {dependency} en el PATH.')
    app_home = Path(os.environ.get('HERDR_APP_HOME', str(Path.home() / '.config/herdr-app'))).resolve()
    status = json.loads(command('herdr-app', 'status'))
    with tempfile.TemporaryDirectory(prefix='herdr-editor-source-') as folder:
        source = Path(folder) / 'source'
        command('git', 'clone', '--quiet', '--no-checkout', REPOSITORY, str(source))
        command('git', '-C', str(source), 'checkout', '--quiet', '--detach', COMMIT)
        if command('git', '-C', str(source), 'rev-parse', 'HEAD').strip() != COMMIT:
            raise ValueError('El checkout no coincide con el commit fijado.')
        usage_source = Path(folder) / 'usage-source'
        command('git', 'clone', '--quiet', '--no-checkout', USAGE_REPOSITORY, str(usage_source))
        command('git', '-C', str(usage_source), 'checkout', '--quiet', '--detach', USAGE_COMMIT)
        if command('git', '-C', str(usage_source), 'rev-parse', 'HEAD').strip() != USAGE_COMMIT:
            raise ValueError('El checkout de Usage Limits no coincide con el commit fijado.')
        shutil.copytree(usage_source / 'mods/usage-limits', source / 'mods/usage-limits')
        ensure_quota_cli()
        install(source, app_home, status)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, RuntimeError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f'Error: {error}')
