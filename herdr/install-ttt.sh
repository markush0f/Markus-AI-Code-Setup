#!/usr/bin/env bash
set -euo pipefail

bin_home="${XDG_BIN_HOME:-$HOME/.local/bin}"
existing="$(command -v ttt || true)"
if [[ -n "$existing" || -x "$bin_home/ttt" ]]; then
  printf 'TTT ya está instalado: %s\n' "${existing:-$bin_home/ttt}"
  exit 0
fi

for dependency in curl python3; do
  command -v "$dependency" >/dev/null 2>&1 || { printf 'Error: falta %s.\n' "$dependency" >&2; exit 1; }
done
case "$(uname -s)/$(uname -m)" in
  Linux/x86_64|Linux/amd64) asset=ttt-linux-amd64; checksum=c1b66aa25b33f8dbe966c9d0b0cd8c2a198ae72e2df180dce294ba84e55b3d13 ;;
  Linux/aarch64|Linux/arm64) asset=ttt-linux-arm64; checksum=9183fce65ef4468a9d5b5671cd8499657a4a1c275c329eab8f9720bf9f37a463 ;;
  Darwin/x86_64) asset=ttt-darwin-amd64; checksum=f26913e21c615960d4e12cffb76245a7c325c16c9f71e82eb629f7df4ba4664f ;;
  Darwin/arm64) asset=ttt-darwin-arm64; checksum=1f1ad4cce2dde4b7307650ff18af430570900477b7acc3530ca816c8137b3e0d ;;
  *) printf 'Error: plataforma no soportada.\n' >&2; exit 1 ;;
esac

staging="$(mktemp -d)"
trap 'rm -rf "$staging"' EXIT
curl -fsSL "https://github.com/eugenioenko/ttt/releases/download/v1.13.0/$asset" -o "$staging/ttt"
python3 - "$staging/ttt" "$checksum" <<'PY'
import hashlib
import sys
from pathlib import Path

if hashlib.sha256(Path(sys.argv[1]).read_bytes()).hexdigest() != sys.argv[2]:
    sys.exit('Error: el SHA-256 de TTT no coincide; no se ha instalado.')
PY
chmod +x "$staging/ttt"
mkdir -p "$bin_home"
mv "$staging/ttt" "$bin_home/ttt"
printf 'TTT v1.13.0 instalado: %s/ttt\n' "$bin_home"
