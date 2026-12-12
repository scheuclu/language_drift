#!/usr/bin/env bash
# Issue #42: what cuts year-to-year noise for mid- and low-frequency words,
# more text or more passes over the same text?
#
# One compass, shared by every arm, so only the slice recipe differs:
#   A  1B tokens/year, 3 passes   (today's recipe; the baseline)
#   B  1B tokens/year, 9 passes   (same text, 3x the updates)
#   C  3B tokens/year, 3 passes   (3x the text, 3x the updates)
#
# B and C cost the same GPU time. Each arm is resumable (finished years are
# skipped) and ends with a noise table in its output directory.
#
#   bash scripts/exp_noise_budget.sh            # on the pod, from the repo root
set -euo pipefail
PY=${PY:-/workspace/venv/bin/python}
YEARS="2019 2020 2021"
OUT=models/exp_noise
mkdir -p $OUT

arm() {  # name, slice-cap ("" = all), passes
  local name=$1 cap=$2 passes=$3
  echo "=== arm $name: cap=${cap:-all} passes=$passes  $(date -u +%FT%TZ)"
  local t0=$(date +%s)
  $PY -u scripts/twec_full.py --years $YEARS --out $OUT/$name \
      --compass-cap 1000000000 --compass-from $OUT/_compass.npz \
      ${cap:+--slice-cap $cap} --slice-epochs $passes
  $PY scripts/noise_table.py $OUT/$name --years $YEARS
  echo "=== arm $name done in $(( $(date +%s) - t0 ))s"
}

# The compass is trained by the first arm and then reused.
if [ ! -f $OUT/_compass.npz ]; then
  echo "=== compass + arm A  $(date -u +%FT%TZ)"
  t0=$(date +%s)
  $PY -u scripts/twec_full.py --years $YEARS --out $OUT/A --compass-cap 1000000000 \
      --slice-cap 1000000000 --slice-epochs 3
  cp $OUT/A/_compass.npz $OUT/_compass.npz
  $PY scripts/noise_table.py $OUT/A --years $YEARS
  echo "=== compass + arm A done in $(( $(date +%s) - t0 ))s"
else
  arm A 1000000000 3
fi
arm B 1000000000 9
arm C "" 3
echo "ALL ARMS DONE $(date -u +%FT%TZ)"
