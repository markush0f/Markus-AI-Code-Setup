#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.local/bin:$PATH"
version="${CODEGRAPH_VERSION:-v0.2.0}"
install_dir="${CODEGRAPH_INSTALL_DIR:-$HOME/.local/bin}"
codegraph_bin="${CODEGRAPH_BIN:-$(command -v codegraph || true)}"

if [[ -z "$codegraph_bin" ]]; then
  command -v curl >/dev/null 2>&1 || { printf 'Error: falta curl para instalar CodeGraph.\n' >&2; exit 1; }
  os="$(uname -s)"
  arch="$(uname -m)"
  case "${os}:${arch}" in
    Linux:x86_64)
      asset="codegraph-linux-amd64"
      expected_sha="2e4c2f0047662772a7ac931aa8d9017cb114e14d91d9857a05c02b9511967051"
      ;;
    Darwin:arm64)
      asset="codegraph-darwin-arm64"
      expected_sha=""
      ;;
    *)
      printf 'Error: plataforma no soportada para binario precompilado de CodeGraph (%s %s).\n' "$os" "$arch" >&2
      exit 1
      ;;
  esac

  url="https://github.com/Lordymine/codegraph/releases/download/${version}/${asset}"
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL --retry 2 --max-time 120 "$url" -o "$tmp/codegraph"
  if [[ "$version" == "v0.2.0" && -n "$expected_sha" ]] && command -v sha256sum >/dev/null 2>&1; then
    printf '%s  %s\n' "$expected_sha" "$tmp/codegraph" | sha256sum -c - >/dev/null
  fi
  mkdir -p "$install_dir"
  install -m 0755 "$tmp/codegraph" "$install_dir/codegraph"
  codegraph_bin="$install_dir/codegraph"
fi

"$codegraph_bin" help >/dev/null 2>&1 || {
  printf 'Error: el ejecutable codegraph no responde correctamente.\n' >&2
  exit 1
}
printf 'CodeGraph disponible: %s (%s).\n' "$codegraph_bin" "$version"
