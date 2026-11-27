import os
import subprocess
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name('install_rtk.sh')


class InstallRtkTest(unittest.TestCase):
    def run_setup(self, agent, fail_gain=False):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        root = Path(directory.name)
        binary = root / 'rtk'
        log = root / 'calls'
        binary.write_text('''#!/bin/sh
printf '%s\\n' "$*" >> "$RTK_LOG"
case "$1" in
  --version) echo 'rtk 1.0.0' ;;
  gain) [ "${RTK_FAIL_GAIN:-0}" != 1 ] ;;
  init) ;;
  *) exit 2 ;;
esac
''')
        binary.chmod(0o755)
        env = {**os.environ, 'RTK_BIN': str(binary), 'RTK_LOG': str(log), 'RTK_FAIL_GAIN': str(int(fail_gain))}
        result = subprocess.run(['bash', str(SCRIPT), agent], env=env, text=True, capture_output=True)
        calls = log.read_text().splitlines() if log.exists() else []
        return result, calls

    def test_initializes_both_agents_globally(self):
        for agent, expected in [('pi', 'init --agent pi --global'), ('antigravity', 'init -g --agent antigravity')]:
            with self.subTest(agent=agent):
                result, calls = self.run_setup(agent)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(calls, ['--version', 'gain', expected])

    def test_refuses_wrong_binary_before_hook_setup(self):
        result, calls = self.run_setup('pi', fail_gain=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(calls, ['--version', 'gain'])

    def test_rejects_unknown_agent(self):
        result, calls = self.run_setup('other')
        self.assertEqual(result.returncode, 2)
        self.assertEqual(calls, [])


if __name__ == '__main__':
    unittest.main()
