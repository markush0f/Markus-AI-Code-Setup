import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


SOURCE = Path(__file__).resolve().parents[1] / 'install.sh'


class SetupTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='herdr setup ')
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        shutil.copyfile(SOURCE, self.root / 'install.sh')
        (self.root / 'install_editor.py').write_text('''import os
from pathlib import Path
with Path(os.environ['SETUP_LOG']).open('a') as log:
    log.write('editor\\n')
raise SystemExit(int(os.environ.get('EDITOR_EXIT', '0')))
''')
        (self.root / 'install-browser.sh').write_text('''#!/bin/bash
printf 'browser\\n' >> "$SETUP_LOG"
exit "${BROWSER_EXIT:-0}"
''')
        (self.root / 'install-gitview.sh').write_text('''#!/bin/bash
printf 'gitview\\n' >> "$SETUP_LOG"
exit "${GITVIEW_EXIT:-0}"
''')
        self.env = dict(os.environ, SETUP_LOG=str(self.root / 'calls'))

    def run_installer(self):
        return subprocess.run(['bash', str(self.root / 'install.sh')], cwd='/',
                              env=self.env, text=True, capture_output=True)

    def test_default_install_includes_app_plugins_in_order(self):
        result = self.run_installer()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(Path(self.env['SETUP_LOG']).read_text(), 'editor\nbrowser\ngitview\n')

    def test_editor_failure_stops_before_later_plugins(self):
        self.env['EDITOR_EXIT'] = '7'
        self.assertEqual(self.run_installer().returncode, 7)
        self.assertEqual(Path(self.env['SETUP_LOG']).read_text(), 'editor\n')

    def test_later_failure_is_not_reported_as_success(self):
        self.env['GITVIEW_EXIT'] = '8'
        result = self.run_installer()
        self.assertEqual(result.returncode, 8)
        self.assertNotIn('Herdr App listo', result.stdout)


if __name__ == '__main__':
    unittest.main()
