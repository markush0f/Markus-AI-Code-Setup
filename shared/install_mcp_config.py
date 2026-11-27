#!/usr/bin/env python3
"""Merge the repository's shared MCP definitions into an agent's config."""
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path


def install(source: Path, destination: Path) -> bool:
    shared = json.loads(source.read_text())
    if not isinstance(shared.get('mcpServers'), dict):
        raise ValueError(f'{source} must contain an mcpServers object')
    current = json.loads(destination.read_text()) if destination.exists() and destination.stat().st_size else {}
    if not isinstance(current, dict) or not isinstance(current.get('mcpServers', {}), dict):
        raise ValueError(f'{destination} has an invalid MCP configuration')
    servers = current.setdefault('mcpServers', {})
    updated = {**current, 'mcpServers': {**servers, **shared['mcpServers']}}
    if updated == current:
        return False
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists() and destination.stat().st_size:
        shutil.copy2(destination, destination.with_name(destination.name + '.bak'))
    fd, temp = tempfile.mkstemp(dir=destination.parent, prefix=destination.name + '.')
    with os.fdopen(fd, 'w') as stream:
        json.dump(updated, stream, ensure_ascii=False, indent=2)
        stream.write('\n')
    os.replace(temp, destination)
    return True


if __name__ == '__main__':
    if install(Path(sys.argv[1]), Path(sys.argv[2])):
        print(f'Configuración MCP actualizada: {sys.argv[2]}')
    else:
        print(f'Configuración MCP al día: {sys.argv[2]}')
