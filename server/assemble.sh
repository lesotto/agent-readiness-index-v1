#!/usr/bin/env bash
# Builds the deployable folder site/ from web/dist + the real data client + the encrypted data bundle.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
rm -rf "$ROOT/site" && mkdir -p "$ROOT/site"
cp -r "$ROOT/web/dist/." "$ROOT/site/"
cp "$ROOT/web/public/ari-client.real.js" "$ROOT/site/ari-client.js"
rm -f "$ROOT/site/ari-client.real.js"
rm -rf "$ROOT/site/data"
sed -i 's/ crossorigin//g' "$ROOT/site/index.html"
node "$ROOT/server/build-bundle.mjs" "$ROOT/site"
grep -q "__PORT_8787__" "$ROOT/site/index.html" || { echo "missing port placeholder"; exit 1; }
ls -la "$ROOT/site"
