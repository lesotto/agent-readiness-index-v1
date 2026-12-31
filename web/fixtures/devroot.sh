#!/bin/sh
# Builds web/.devroot: dist + data where real files win and sample fixtures fill gaps.
cd "$(dirname "$0")/.." || exit 1
mkdir -p .devroot && find .devroot -mindepth 1 -maxdepth 1 ! -name frame.html -exec rm -rf {} + && cp -r dist/. .devroot/
cp public/ari-client.js .devroot/ari-client.js
mkdir -p .devroot/data && cp -r fixtures/data/. .devroot/data/
[ "$1" = "fixtures" ] || cp -r ../data/. .devroot/data/
