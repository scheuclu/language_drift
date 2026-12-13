#!/usr/bin/env bash
# Upload the regenerated web data to Vercel Blob under data/<version>/ (default v4).
# Run AFTER scripts/export_web.sh. Then point web/lib/data-source.ts at the new
# version and copy feed.json to web/lib/feed.json.
# The token is read from web/.env.local (vercel env pull, keep only the blob line).
set -euo pipefail
cd "$(dirname "$0")/.."

VER="${1:-v4}"
TOKEN="$(grep BLOB_READ_WRITE_TOKEN web/.env.local | cut -d'"' -f2)"
WD="web/public/data"

put() {
  local src="$1" dest="$2"
  echo "→ $dest  ($(du -h "$src" | cut -f1))"
  BLOB_READ_WRITE_TOKEN="$TOKEN" npx -y vercel@latest blob put "$src" \
    --pathname "data/$VER/$dest" --access public --force >/dev/null
}

put "$WD/packed/vecs.bin"            vecs.bin
put "$WD/packed/neighbors.bin"       neighbors.bin
put "$WD/packed/neighbors_index.json" neighbors_index.json
put "$WD/manifest.json"              manifest.json
put "$WD/drift_gallery.json"         drift_gallery.json
put "$WD/arith.bin"                  arith.bin
put "$WD/space.bin"                  space.bin
put "$WD/space_index.json"           space_index.json
put "$WD/space_freq.bin"             space_freq.bin

echo "all uploaded to data/$VER/"
