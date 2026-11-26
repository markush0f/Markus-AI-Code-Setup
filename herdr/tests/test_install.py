import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest


INSTALLER = Path(__file__).resolve().parents[1] / 'install-browser.sh'


class InstallerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='herdr install ')
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        self.bin = self.home / 'bin'
        self.bin.mkdir()
        self.env = dict(os.environ, HOME=str(self.home),
                        HERDR_APP_HOME=str(self.home / 'herdr app'),
                        XDG_BIN_HOME=str(self.bin),
                        PATH=f'{self.bin}:/usr/bin:/bin')
        self.destination = Path(self.env['HERDR_APP_HOME']) / 'mods/code-setup-terminal-browser'
        self.tool('herdr-app', 'exit 0')
        self.tool('terminal-browser', 'exit 0')
        self.tool('curl', 'echo "unexpected download" >&2; exit 99')

    def tool(self, name, body):
        path = self.bin / name
        path.write_text('#!/bin/bash\nset -eu\n' + body + '\n')
        path.chmod(0o755)

    def run_installer(self):
        return subprocess.run(['bash', str(INSTALLER)], env=self.env,
                              text=True, capture_output=True)

    def test_install_and_repeat_preserve_settings(self):
        settings = Path(self.env['HERDR_APP_HOME']) / 'keys.json'
        settings.parent.mkdir()
        settings.write_text('{"global": {}}\n')
        result = self.run_installer()
        self.assertEqual(result.returncode, 0, result.stderr)
        # Herdr puede generar archivos auxiliares dentro del mod.
        (self.destination / 'gpui-kit.d.ts').write_text('generated')
        result = self.run_installer()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.destination / 'gpui-kit.d.ts').read_text(), 'generated')
        manifest = json.loads((self.destination / 'mod.json').read_text())
        self.assertEqual(manifest['palette'][0]['args']['argv'],
                         [str(self.bin / 'terminal-browser'), 'open'])
        self.assertEqual(settings.read_text(), '{"global": {}}\n')

    def test_refuse_existing_custom_mod(self):
        self.destination.mkdir(parents=True)
        marker = self.destination / 'main.js'
        marker.write_text('custom')
        result = self.run_installer()
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(marker.read_text(), 'custom')

    def test_refuse_symlink(self):
        self.destination.parent.mkdir(parents=True)
        self.destination.symlink_to(self.home / 'absent')
        self.assertNotEqual(self.run_installer().returncode, 0)
        self.assertTrue(self.destination.is_symlink())

    def test_check_failure_does_not_install(self):
        self.tool('herdr-app', 'exit 1')
        self.assertNotEqual(self.run_installer().returncode, 0)
        self.assertFalse(self.destination.exists())

    def test_missing_browser_uses_official_installer_without_setup(self):
        (self.bin / 'terminal-browser').unlink()
        self.tool('curl', '''
[[ "$1" == '-fsSL' && "$2" == 'https://terminal-browser.sh/install' && "$3" == '-o' ]]
cat > "$4" <<'INSTALL'
set -eu
[[ "$TERMINAL_BROWSER_SKIP_SETUP" == 1 ]]
printf '#!/bin/sh\\nexit 0\\n' > "$XDG_BIN_HOME/terminal-browser"
chmod +x "$XDG_BIN_HOME/terminal-browser"
INSTALL
''')
        result = self.run_installer()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(self.destination.exists())

    def test_download_failure_does_not_install_mod(self):
        (self.bin / 'terminal-browser').unlink()
        self.assertNotEqual(self.run_installer().returncode, 0)
        self.assertFalse(self.destination.exists())


if __name__ == '__main__':
    unittest.main()
