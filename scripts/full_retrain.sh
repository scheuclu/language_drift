#!/usr/bin/env bash
# The full retrain, from tokenized snapshots to twelve yearly embeddings.
# Run on the pod from the repo root, after Stage 1A has tokenized every year
# into data/tokens/snap/ (scripts/run_data_pipeline.py --all).
#
#   TOKENS=1000000000 PASSES=9 bash scripts/full_retrain.sh prep    # CPU only: vocab + encode
#   TOKENS=1000000000 PASSES=9 bash scripts/full_retrain.sh train   # GPU: compass + 12 slices
#
#   TOKENS  tokens per year to train on (must not exceed what was tokenized); empty = all
#   PASSES  slice passes per year
#
# It works in its own data directory (data_full/), linking the tokenized text
# rather than copying it, so an experiment still reading data/ is not disturbed.
# Every step is resumable: finished snapshots and finished years are skipped.
set -euo pipefail
PY=${PY:-/workspace/venv/bin/python}
SRC=data/tokens
export LD_DATA_DIR=data_full
OUT=models/embeddings_twec_full
WORKERS=${WORKERS:-6}

prep() {
  mkdir -p $LD_DATA_DIR/tokens/snap
  for f in $SRC/snap/*.txt.gz $SRC/snap/*.freq.json $SRC/snap/*.meta.json; do
    ln -sf "$(realpath "$f")" $LD_DATA_DIR/tokens/snap/
  done
  cp -f $SRC/*_freqs.json $SRC/*_meta.json $LD_DATA_DIR/tokens/
  echo "=== build vocab $(date -u +%FT%TZ)"
  $PY -u scripts/run_data_pipeline.py --build-vocab
  echo "=== encode (${TOKENS:-all} tokens/year) $(date -u +%FT%TZ)"
  $PY -u scripts/run_data_pipeline.py --encode --workers $WORKERS ${TOKENS:+--encode-tokens-per-year $TOKENS}
  echo "=== prep done $(date -u +%FT%TZ)"
  du -sh $LD_DATA_DIR
}

train() {
  echo "=== train: passes=$PASSES $(date -u +%FT%TZ)"
  $PY -u scripts/twec_full.py --out $OUT --slice-epochs "$PASSES"
  $PY scripts/noise_table.py $OUT
  echo "=== train done $(date -u +%FT%TZ)"
}

case "${1:-}" in
  prep) prep ;;
  train) train ;;
  all) prep; train ;;
  *) echo "usage: [TOKENS=N] PASSES=N $0 prep|train|all" >&2; exit 2 ;;
esac
