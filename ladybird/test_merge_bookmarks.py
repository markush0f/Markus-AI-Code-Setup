import json
import tempfile
import unittest
from pathlib import Path

from merge_bookmarks import merge


class MergeBookmarksTest(unittest.TestCase):
    def test_adds_only_new_urls_and_keeps_backup(self):
        with tempfile.TemporaryDirectory() as directory:
            profile = Path(directory) / 'Bookmarks.json'
            source = Path(directory) / 'project.json'
            original = {'version': 2, 'items': [{'type': 'bookmark', 'url': 'https://keep.test', 'title': 'Keep'}]}
            project = {'version': 2, 'items': [
                {'type': 'bookmark', 'url': 'https://keep.test', 'title': 'Duplicate'},
                {'type': 'bookmark', 'url': 'https://new.test', 'title': 'New'},
            ]}
            profile.write_text(json.dumps(original))
            source.write_text(json.dumps(project))

            self.assertEqual(merge(profile, source), 1)
            merged = json.loads(profile.read_text())
            self.assertEqual([item['title'] for item in merged['items']], ['Keep', 'New'])
            self.assertEqual(json.loads(profile.with_suffix('.json.bak').read_text()), original)
            self.assertEqual(merge(profile, source), 0)

    def test_creates_missing_profile_file(self):
        with tempfile.TemporaryDirectory() as directory:
            profile = Path(directory) / 'Bookmarks.json'
            source = Path(directory) / 'project.json'
            source.write_text(json.dumps({'version': 2, 'items': [{'type': 'bookmark', 'url': 'https://new.test'}]}))
            self.assertEqual(merge(profile, source), 1)
            self.assertEqual(json.loads(profile.read_text())['items'][0]['url'], 'https://new.test')


if __name__ == '__main__':
    unittest.main()
