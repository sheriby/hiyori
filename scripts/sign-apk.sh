#!/usr/bin/env bash
set -euo pipefail
: "${STORE:?}" "${STORE_PASS:?}" "${KEY_ALIAS:?}" "${KEY_PASS:?}"
apk=${1:?Missing output APK}
umask 077
key=$(mktemp "$RUNNER_TEMP/hiyori.XXXXXXXX")
trap 'rm -f "$key"' EXIT
printf '%s' "$STORE" | base64 --decode > "$key"
unset STORE
tools="$ANDROID_HOME/build-tools/36.0.0/apksigner"
"$tools" sign --ks "$key" --ks-key-alias "$KEY_ALIAS" --ks-pass env:STORE_PASS \
  --key-pass env:KEY_PASS --out "$apk" android/app/build/outputs/apk/release/app-release-unsigned.apk
unset STORE_PASS KEY_PASS
certs=$("$tools" verify --print-certs "$apk")
expected=8db510af4541088aaa13b04c1ca3557daa81f1634657baa33636600555450c9d
printf '%s\n' "$certs"
grep -Fqx "Signer #1 certificate SHA-256 digest: $expected" <<< "$certs" || {
  echo "Unexpected APK signing certificate" >&2
  exit 1
}
sha256sum "$apk" > SHA256SUMS
