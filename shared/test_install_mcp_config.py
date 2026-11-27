import json
import tempfile
import unittest
from pathlib import Path

from install_mcp_config import install


class InstallMcpConfigTest(unittest.TestCase):
    def test_merges_shared_servers_preserves_other_servers_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'shared.json'
            target = Path(directory) / 'mcp.json'
            source.write_text(json.dumps({'mcpServers': {
                'playwright': {'command': 'npx', 'args': ['-y', 'playwright-mcp']},
            }}))
            original = {'mcpServers': {'custom': {'url': 'https://example.test'},
                                       'playwright': {'command': 'old'}}}
            target.write_text(json.dumps(original))

            self.assertTrue(install(source, target))
            result = json.loads(target.read_text())['mcpServers']
            self.assertEqual(result['custom'], original['mcpServers']['custom'])
            self.assertEqual(result['playwright'], {'command': 'npx', 'args': ['-y', 'playwright-mcp']})
            self.assertEqual(json.loads(target.with_name('mcp.json.bak').read_text()), original)
            self.assertFalse(install(source, target))

    def test_creates_target_if_missing(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'shared.json'
            target = Path(directory) / 'nested/mcp.json'
            source.write_text(json.dumps({'mcpServers': {'recraft': {'url': 'https://example.test'}}}))
            self.assertTrue(install(source, target))
            self.assertIn('recraft', json.loads(target.read_text())['mcpServers'])


if __name__ == '__main__':
    unittest.main()
