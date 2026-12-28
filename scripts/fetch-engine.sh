#!/usr/bin/env bash
# Downloads the engine files, checks each SHA-256, and splits the large network.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p engine
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
W=https://raw.githubusercontent.com/Sir-Teo/web-katrain/7bbbebbb8972fea99aa3781fdd935698df99a047/public
get() { # url, name, sha256
  curl -fsSL --retry 3 -o "$tmp/$2" "$1"
  echo "$3  $tmp/$2" | sha256sum -c --quiet
}
get "$W/native/katago.wasm" katago.wasm d91d76b410c87048b8637916cdcd9f91697484b1e846339dd7afef5c412a6876
get "$W/native/katago.mjs" katago.mjs 33c93aa74f7f660ff032fd2bb45e59b84c4716121b1f9320ceee6b61a24b8911
get "$W/models/katago-small.bin.gz" small.bin.gz f5d32604e3675c480c7c8f6aa579a1ea857135628a0afccc8fa56330fbacd38d
get https://media.katagotraining.org/uploaded/networks/models_extra/b18c384nbt-humanv0.bin.gz human.bin.gz \
  637746e44f0efe00ad1245a50aa9bbf0716efe364c43965ead97bd6835d84ab5
split -b 24m -d -a 1 "$tmp/human.bin.gz" "$tmp/human.part"
rm "$tmp/human.bin.gz"
mv "$tmp"/* engine/
