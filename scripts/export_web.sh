#!/usr/bin/env bash
# Turn trained embeddings into the site's data files, in dependency order.
#
#   bash scripts/export_web.sh            # from the repo root
#
# Reads   $LD_MODELS_DIR/aligned/{year}.npy (default models/aligned), the
#         vocabulary and year counts under $LD_DATA_DIR/vocab
# Writes  $LD_WEB_DATA_DIR (default web/public/data): manifest.json, arith.bin,
#         space.bin, space_index.json, space_freq.bin, packed/{vecs.bin,
#         neighbors.bin, neighbors_index.json}, and feed.json
# Upload afterwards with scripts/upload_v4.sh <version>.
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PY:-uv run python}
OUT=$($PY -c "import sys; sys.path.insert(0, '.'); from config import WEB_DATA_DIR; print(WEB_DATA_DIR)" | tail -1)
stage() { echo "@@STAGE $1 $(date -u +%T)"; }

stage web_data;   $PY -u scripts/precompute_web_data.py
stage vectors;    $PY -u scripts/precompute_vectors.py
stage arithmetic; $PY -u scripts/precompute_arithmetic.py
stage tsne;       $PY -u scripts/precompute_tsne.py
stage space_freq; $PY -u scripts/precompute_space_freq.py
stage pack;       $PY -u scripts/pack_web_data.py
stage feed;       $PY -u scripts/precompute_feed.py --data "$OUT/packed" --out "$OUT/feed.json"
echo "@@DONE $(date -u +%T)"
du -sh "$OUT/packed" "$OUT"/*.bin "$OUT"/*.json 2>/dev/null
