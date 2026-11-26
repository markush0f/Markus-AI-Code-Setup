import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]


class TttTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='ttt panel ')
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        self.bin = self.home / 'bin'
        self.bin.mkdir()
        self.env = dict(os.environ, HOME=str(self.home),
                        XDG_BIN_HOME=str(self.bin), PATH=f'{self.bin}:/usr/bin:/bin',
                        CALL_LOG=str(self.home / 'call'))
        self.tool('herdr-app', 'printf "%s" "$3" > "$CALL_LOG"')
        self.tool('curl', 'exit 99')

    def tool(self, name, body):
        target = self.bin / name
        target.write_text('#!/bin/sh\nset -eu\n' + body + '\n')
        target.chmod(0o755)

    def run_script(self, name, *args):
        return subprocess.run(['bash', str(ROOT / name), *args], env=self.env,
                              text=True, capture_output=True)

    def test_existing_editor_is_preserved_without_download(self):
        self.tool('ttt', 'exit 0')
        self.assertEqual(self.run_script('install-ttt.sh').returncode, 0)

    def test_bad_checksum_never_installs_binary(self):
        self.tool('curl', 'printf corrupted > "$4"')
        result = self.run_script('install-ttt.sh')
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('SHA-256', result.stderr)
        self.assertFalse((self.bin / 'ttt').exists())

    def test_download_failure_never_installs_binary(self):
        self.assertEqual(self.run_script('install-ttt.sh').returncode, 99)
        self.assertFalse((self.bin / 'ttt').exists())

    def test_opens_right_panel_with_safe_folder_arguments(self):
        self.tool('ttt', 'exit 0')
        folder = self.home / "repo con espacios y 'comillas'"
        folder.mkdir()
        result = self.run_script('open-ttt.sh', str(folder))
        self.assertEqual(result.returncode, 0, result.stderr)
        args = json.loads(Path(self.env['CALL_LOG']).read_text())
        self.assertEqual(args, {'place': 'right', 'folder': str(folder),
                               'argv': [str(self.bin / 'ttt'), '--new-window', str(folder)]})

    def test_invalid_folder_does_not_open_panel(self):
        self.tool('ttt', 'exit 0')
        self.assertNotEqual(self.run_script('open-ttt.sh', str(self.home / 'missing')).returncode, 0)
        self.assertFalse(Path(self.env['CALL_LOG']).exists())

    def test_missing_editor_does_not_open_panel(self):
        self.assertNotEqual(self.run_script('open-ttt.sh').returncode, 0)
        self.assertFalse(Path(self.env['CALL_LOG']).exists())


if __name__ == '__main__':
    unittest.main()
