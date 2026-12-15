#!/usr/bin/env bash
# Optional local synthesizer. Never replace an existing environment or cache.
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -e .voicevox || -L .voicevox ]]; then
  echo ".voicevox already exists. Move it aside before installing." >&2
  exit 1
fi
if [[ "$(uname -sm)" != "Darwin arm64" ]]; then
  echo "This installer requires an Apple Silicon Mac." >&2
  exit 1
fi
for cmd in uv lame curl tar shasum; do
  command -v "$cmd" >/dev/null || { echo "Missing $cmd" >&2; exit 1; }
done

temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
fetch() {
  local url=$1 digest=$2 file
  file="$temp/${url##*/}"
  if [[ -n "${HIYORI_DOWNLOADS:-}" && -f "$HIYORI_DOWNLOADS/${url##*/}" ]]; then
    cp "$HIYORI_DOWNLOADS/${url##*/}" "$file"
  else
    curl --fail --location --proto '=https' --retry 3 -o "$file" "$url"
  fi
  printf '%s  %s\n' "$digest" "$file" | shasum -a 256 -c -
}
base=https://github.com/VOICEVOX
wheel=voicevox_core-0.17.1-cp310-abi3-macosx_11_0_arm64.whl
runtime=voicevox_onnxruntime-osx-arm64-1.17.3.tgz
dictionary=open_jtalk_dic_utf_8-1.11.tar.gz
fetch "$base/voicevox_core/releases/download/0.17.1/$wheel" 1c3a1c01aa41e560f704c4888d3fb93bf1ee1393cc5ee8417e2a6bd8ca26e2ef
fetch "$base/onnxruntime-builder/releases/download/voicevox_onnxruntime-1.17.3/$runtime" 96d7ea1928a0a15485492d37621387df50f40a792e2a6817d4df73ecd18571f2
fetch "https://downloads.sourceforge.net/project/open-jtalk/Dictionary/open_jtalk_dic-1.11/$dictionary" 33e9cd251bc41aa2bd7ca36f57abbf61eae3543ca25ca892ae345e394cb10549
fetch "$base/voicevox_vvm/releases/download/0.17.1/0.vvm" ecd35374d4182cd883cba5040376f7f888cc6ba248b1c2f4cea07cdb34bb1318
fetch "$base/voicevox_vvm/releases/download/0.17.1/1.vvm" e16ffb6fc3e13e1be4ebc3831cc39df019cbac96b28bbed7653a4bb51c4d7d5d
fetch "$base/voicevox_vvm/releases/download/0.17.1/4.vvm" 716d2900f6b93ba22119af0e236c32fdbf6fea81c519b5d4830afcb2db349522
fetch "$base/voicevox_vvm/releases/download/0.17.1/5.vvm" 67451cdbc3e473dba4d09c878903a656be9e7030cb5901155e5a51634ed8b318
fetch "$base/voicevox_vvm/releases/download/0.17.1/15.vvm" c29b0c0f8e332fcedc2a5de4b4426feb75fc9f587c314da99af8dbc964287221

uv venv --python 3.12 .voicevox
uv pip install --python .voicevox/bin/python numpy==2.5.5 "$temp/$wheel"
tar -xzf "$temp/$runtime" -C .voicevox
tar -xzf "$temp/$dictionary" -C .voicevox
cp "$temp/0.vvm" "$temp/1.vvm" "$temp/4.vvm" "$temp/5.vvm" "$temp/15.vvm" .voicevox/
.voicevox/bin/python scripts/word-voice.py </dev/null
echo "VOICEVOX is ready."
