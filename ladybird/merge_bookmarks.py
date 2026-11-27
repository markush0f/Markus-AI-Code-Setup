#!/usr/bin/env python3
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path


def merge(bookmarks: Path, source: Path) -> int:
    current = json.loads(bookmarks.read_text()) if bookmarks.exists() else {'version': 2, 'items': []}
    existing = {item.get('url') for item in current['items'] if item.get('type') == 'bookmark'}
    added = [item for item in json.loads(source.read_text())['items'] if item.get('url') not in existing]
    if added:
        if bookmarks.exists():
            shutil.copy2(bookmarks, bookmarks.with_suffix('.json.bak'))
        current['items'].extend(added)
        fd, temp = tempfile.mkstemp(dir=bookmarks.parent, prefix='Bookmarks.json.')
        with os.fdopen(fd, 'w') as stream:
            json.dump(current, stream, ensure_ascii=False, separators=(',', ':'))
            stream.write('\n')
        os.replace(temp, bookmarks)
    return len(added)


if __name__ == '__main__':
    print(f'{merge(Path(sys.argv[1]), Path(sys.argv[2]))} marcadores del proyecto añadidos; se conservaron los existentes.')
