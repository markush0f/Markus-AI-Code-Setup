import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location('installer', Path(__file__).resolve().parents[1] / 'install_editor.py')
installer = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(installer)
LAYOUT = {'id': 'root', 'children': [
    {'id': 'files', 'content': {'mod': 'files', 'props': {'keep': True}}},
    {'id': 'status', 'type': 'block', 'content': {'mod': 'workspace-status'}, 'size': {'px': 28}},
    {'id': 'other', 'content': {'mod': 'personal'}}]}


class EditorInstallerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='native editor ')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.home = self.root / 'app'
        self.source = self.root / 'source'
        (self.home / 'layouts').mkdir(parents=True)
        self.layout_path = self.home / 'layouts/mine.json'
        self.layout_path.write_text(json.dumps(LAYOUT))
        self.keys_path = self.home / 'keys.json'
        self.keys_path.write_text('{"global":{"ctrl-s":"personal.save"}}')
        self.original_keys = self.keys_path.read_text()
        for mod in installer.MODS:
            folder = self.source / 'mods' / mod
            folder.mkdir(parents=True)
            (folder / 'mod.json').write_text('{"place":"none"}')
            (folder / 'main.js').write_text('original code')
        (self.source / 'keys.json').write_text('{"mod:editor":{"ctrl-s":"editor.save"}}')
        self.calls = []
        self.mock_command = patch.object(installer, 'command', side_effect=self.command)
        self.mock_enable = patch.object(installer, 'enable_files')
        self.mock_command.start()
        self.mock_enable.start()
        self.addCleanup(self.mock_command.stop)
        self.addCleanup(self.mock_enable.stop)

    def command(self, *args):
        self.calls.append(args)
        if args[1:3] == ('do', 'layout.clone'):
            names = json.loads(args[3])
            data = json.loads((self.home / f'layouts/{names["name"]}.json').read_text())
            data['cloned_from'] = {'name': names['name']}
            (self.home / f'layouts/{names["as"]}.json').write_text(json.dumps(data))
        return '{"errors":[]}' if args[1] == 'status' else ''

    def install(self, name='mine'):
        installer.install(self.source, self.home, {'layout': name})

    def test_layout_is_scoped_and_idempotent(self):
        expected = copy.deepcopy(LAYOUT)
        expected['children'][0]['content']['mod'] = 'files-editor'
        self.assertEqual(installer.editor_layout(LAYOUT), expected)
        self.assertEqual(installer.editor_layout(expected), expected)
        self.assertEqual(LAYOUT['children'][0]['content']['mod'], 'files')

    def test_unknown_files_mod_is_not_replaced(self):
        custom = copy.deepcopy(LAYOUT)
        custom['children'][0]['content']['mod'] = 'my-files'
        with self.assertRaises(ValueError):
            installer.editor_layout(custom)

    def test_missing_files_block_is_not_invented(self):
        with self.assertRaises(ValueError):
            installer.editor_layout({'id': 'root'})

    def test_keys_conflicts_are_preserved(self):
        original = {'mod:editor': {'ctrl-s': 'my-save'}, 'global': {'alt-1': 'mine'}}
        merged = installer.merged_keys(original, {'mod:editor': {'ctrl-s': 'editor.save', 'ctrl-g': 'editor.goto'}})
        self.assertEqual(merged['mod:editor']['ctrl-s'], 'my-save')
        self.assertEqual(merged['mod:editor']['ctrl-g'], 'editor.goto')
        self.assertEqual(merged['global'], original['global'])

    def test_install_preserves_and_backs_up_configuration(self):
        self.install()
        for mod in installer.MODS:
            self.assertEqual((self.home / 'mods' / mod / 'main.js').read_text(), 'original code')
        self.assertEqual(json.loads(self.keys_path.read_text())['global']['ctrl-s'], 'personal.save')
        self.assertEqual(json.loads(self.layout_path.read_text())['children'][0]['content']['mod'], 'files-editor')
        backups = list((self.home / 'backups/code-setup-editor').iterdir())
        self.assertEqual(len(backups), 1)
        self.assertEqual((backups[0] / 'keys.json').read_text(), self.original_keys)
        self.assertEqual(json.loads((backups[0] / 'mine.json').read_text()), LAYOUT)
        self.install()
        self.assertEqual(len(list((self.home / 'backups/code-setup-editor').iterdir())), 1)

    def test_existing_custom_mod_prevents_any_install(self):
        target = self.home / 'mods/editor'
        target.mkdir(parents=True)
        (target / 'main.js').write_text('personal')
        with self.assertRaises(ValueError):
            self.install()
        self.assertEqual((target / 'main.js').read_text(), 'personal')
        self.assertEqual(self.keys_path.read_text(), self.original_keys)
        self.assertFalse((self.home / 'mods/files-editor').exists())

    def test_symlink_mod_is_refused(self):
        (self.home / 'mods').mkdir()
        (self.home / 'mods/editor').symlink_to(self.source / 'mods/editor')
        with self.assertRaises(ValueError):
            self.install()

    def test_failed_check_changes_nothing(self):
        with patch.object(installer, 'command', side_effect=subprocess.CalledProcessError(1, ['check'])):
            with self.assertRaises(subprocess.CalledProcessError):
                self.install()
        self.assertEqual(self.keys_path.read_text(), self.original_keys)
        self.assertEqual(json.loads(self.layout_path.read_text()), LAYOUT)
        self.assertFalse((self.home / 'mods/editor').exists())

    def test_shipped_layout_is_cloned_not_modified(self):
        (self.home / 'installed.json').write_text('{"layout:mine":{}}')
        self.install()
        self.assertEqual(json.loads(self.layout_path.read_text()), LAYOUT)
        clone = json.loads((self.home / 'layouts/mine-editor.json').read_text())
        self.assertEqual(clone['children'][0]['content']['mod'], 'files-editor')
        self.assertIn('cloned_from', clone)

    def test_concurrent_config_change_is_not_overwritten(self):
        self.keys_path.write_text('{"changed":true}')
        with self.assertRaises(ValueError):
            installer.save_json(self.keys_path, self.original_keys, {'new': True}, self.home / 'backup')
        self.assertEqual(self.keys_path.read_text(), '{"changed":true}')


if __name__ == '__main__':
    unittest.main()
