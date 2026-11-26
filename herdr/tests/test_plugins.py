import os
from pathlib import Path
import subprocess
import tempfile
import unittest


INSTALLER = Path(__file__).resolve().parents[1] / 'install-sidebar.sh'
SOURCE = 'alexarthurs/herdr-sidebar/plugins/herdr-sidebar'
HERDR_STUB = '''
if [ "$*" = 'plugin list' ]; then
  printf '%s\\n' "${PLUGIN_LIST:-No plugins installed.}"
  exit "${LIST_EXIT:-0}"
fi
printf '%s\\n' "$@" > "$CALL_LOG"
exit "${PLUGIN_EXIT:-0}"
'''


class PluginInstallerTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='herdr plugins ')
        self.addCleanup(self.temp.cleanup)
        self.home = Path(self.temp.name)
        self.bin = self.home / 'bin'
        self.bin.mkdir()
        self.env = dict(os.environ, HOME=str(self.home),
                        PATH=f'{self.bin}:/usr/bin:/bin',
                        HERDR_INSTALL_DIR=str(self.bin),
                        CALL_LOG=str(self.home / 'calls'))
        self.tool('herdr', HERDR_STUB)
        self.tool('curl', 'exit 99')

    def tool(self, name, body):
        path = self.bin / name
        path.write_text('#!/bin/sh\nset -eu\n' + body + '\n')
        path.chmod(0o755)

    def run_installer(self):
        return subprocess.run(['bash', str(INSTALLER)], env=self.env,
                              text=True, capture_output=True)

    def test_install_original_plugin_at_pinned_release(self):
        result = self.run_installer()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(Path(self.env['CALL_LOG']).read_text().splitlines(),
                         ['plugin', 'install', '--yes', '--ref', 'v0.16.0', SOURCE])

    def test_repeated_install_only_enables_same_plugin(self):
        self.env['PLUGIN_LIST'] = (
            f'- herdr-sidebar (herdr-sidebar) disabled [github:{SOURCE}@v0.16.0]')
        result = self.run_installer()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(Path(self.env['CALL_LOG']).read_text().splitlines(),
                         ['plugin', 'enable', 'herdr-sidebar'])

    def test_enabled_plugin_needs_no_running_server(self):
        self.env['PLUGIN_LIST'] = (
            f'- herdr-sidebar (herdr-sidebar) enabled [github:{SOURCE}@v0.16.0]')
        self.env['PLUGIN_EXIT'] = '1'
        self.assertEqual(self.run_installer().returncode, 0)
        self.assertFalse(Path(self.env['CALL_LOG']).exists())

    def test_other_source_or_version_is_not_replaced(self):
        self.env['PLUGIN_LIST'] = '- herdr-sidebar (herdr-sidebar) enabled [local:/custom]'
        self.assertNotEqual(self.run_installer().returncode, 0)
        self.assertFalse(Path(self.env['CALL_LOG']).exists())

    def test_list_failure_does_not_install(self):
        self.env['LIST_EXIT'] = '7'
        self.assertEqual(self.run_installer().returncode, 7)
        self.assertFalse(Path(self.env['CALL_LOG']).exists())

    def test_install_failure_is_propagated(self):
        self.env['PLUGIN_EXIT'] = '8'
        self.assertEqual(self.run_installer().returncode, 8)

    def test_missing_tui_downloads_official_installer(self):
        (self.bin / 'herdr').unlink()
        # El falso instalador crea el mismo CLI, respetando HERDR_INSTALL_DIR.
        bootstrap = ('#!/bin/sh\nset -eu\n'
                     'cat > "$HERDR_INSTALL_DIR/herdr" <<\'HERDR\'\n'
                     '#!/bin/sh\nset -eu\n' + HERDR_STUB + '\nHERDR\n'
                     'chmod +x "$HERDR_INSTALL_DIR/herdr"\n')
        self.tool('curl', '''
[ "$1" = -fsSL ]
[ "$2" = https://herdr.dev/install.sh ]
[ "$3" = -o ]
cat > "$4" <<'INSTALL'
''' + bootstrap + '\nINSTALL')
        result = self.run_installer()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((self.bin / 'herdr').exists())
        self.assertIn(SOURCE, Path(self.env['CALL_LOG']).read_text())

    def test_failed_download_does_not_install_plugin(self):
        (self.bin / 'herdr').unlink()
        self.assertEqual(self.run_installer().returncode, 99)
        self.assertFalse(Path(self.env['CALL_LOG']).exists())


if __name__ == '__main__':
    unittest.main()
