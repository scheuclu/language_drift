# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Trains per-year Word2Vec (SGNS) embeddings on FineWeb (Common Crawl) slices from 2014–2025 into a single shared coordinate space (TWEC/compass), and measures cosine drift to quantify how English usage shifts over time. The interactive site lives in `web/` (Next.js) and reads its data from Vercel Blob.

## Environment

Python 3.13 managed with `uv`. All commands run via `uv run ...`. There is no test suite, linter, or formatter configured — don't invent one.

### Pipeline & Training Commands
```bash
uv sync                              # install deps

# Current TWEC/compass training pipeline:
uv run python scripts/twec_full.py [--smoke] [--device cuda|cpu]

# Subsets / budget experiments (all optional; defaults reproduce the full run):
uv run python scripts/twec_full.py --years 2019 2020 2021 --slice-cap 1000000000 --slice-epochs 3 --out models/DIR
uv run python scripts/noise_table.py models/DIR   # year-to-year movement by frequency band

# Rented pods (RunPod). Every pod gets a deadline and ends itself when idle:
python3 scripts/pod.py status | volume | create | extend | terminate   # see its docstring
bash scripts/pod_job.sh <name> [--then-shutdown] -- <cmd>             # on the pod

# Re-tune slice training (warm-start from existing compass):
uv run python scripts/twec_tune_slices.py --epochs E --lr L --out models/DIR [--device cuda]

# Legacy per-year training & post-hoc alignment:
uv run python scripts/run_data_pipeline.py [--year Y | --years Y.. | --all | --build-vocab | --encode] [--workers N]
uv run python scripts/run_training.py     [--year Y | --all] [--device cuda|cpu]
uv run python scripts/run_analysis.py     [--align | --drift | --all]

# Streamlit data browser utility:
uv run streamlit run app.py          # FineWeb sample browser
```

### Web Data Precomputation & Hosting
```bash
# Run full web precomputes and packing in order:
./scripts/run_regen_500.sh

# Rebuild the landing feed + noise table (small, committed: web/lib/feed.json).
# Needs vecs.bin, space_index.json, space_freq.bin in --data or its parent:
uv run python scripts/precompute_feed.py [--data web/public/data/packed]
uv run python scripts/precompute_insights.py [--data web/public/data/packed]   # web/lib/insights.json
uv run python scripts/precompute_years.py [--data web/public/data/packed]      # web/lib/years.json (run after precompute_feed.py)

# Upload packed artifacts to Vercel Blob:
./scripts/upload_v4.sh [version_tag]
```

## Pipeline architecture

The pipeline has hard ordering dependencies — each stage consumes artifacts the previous stage writes to `data/` or `models/` (both gitignored). Changing a stage's output format will break every downstream stage.

```
1A stream+tokenize (per snapshot) ─► data/tokens/snap/{snapshot}.txt.gz
   one child process per snapshot       data/tokens/snap/{snapshot}.freq.json, .meta.json
   then merged per year              ─► data/tokens/{year}_freqs.json, {year}_meta.json
                       │
                       ▼ (needs ALL years' freqs)
1B build-vocab                 ─► data/vocab/vocab.json   (id 0 = <UNK>)
                                  data/vocab/year_counts.npz  ([V, years] raw counts)
                       │
                       ▼ (needs vocab + per-snapshot tokenized text)
1C encode (per snapshot)       ─► data/tokens/snap/{snapshot}.npy  (int32)
                                  data/tokens/{year}_offsets.json  (order + sizes)
                       │
                       ▼ (a year's snapshots are concatenated in RAM)
Stage 2  train — TWEC/compass  ─► models/embeddings_twec_full/{year}.npy (V × 300)
  (scripts/twec_full.py)          shared frozen-context frame, no alignment;
                       │          copied into models/aligned/ for the export
                       ▼
Stage 3  precompute + pack     ─► web/public/data/{manifest.json, vecs.bin,
  (precompute_*.py +               neighbors.bin + index, arith.bin, space*}
   pack_web_data.py)        │     (gitignored — a local build intermediate)
                       ▼ (uploaded, NOT committed to git)
Stage 4  Vercel Blob           ─► data/v5/* — the client range-fetches one
                                  word's slice at runtime
```

Key cross-cutting facts:
- **All hyperparameters and paths live in `config.py`.** Don't hardcode them in modules — import. `YEARS = range(2014, 2026)`, `ANCHOR_YEAR=2018`, `EMBEDDING_DIM=300`, `BATCH_SIZE=32768`, `WINDOW_SIZE=10`, `NUM_NEGATIVE_SAMPLES=15`, `NUM_EPOCHS=3`, `LEARNING_RATE=0.0075`, `MAX_VOCAB_SIZE=200_000`, `MIN_WORD_PM=0.05`, `MIN_YEARS_FOR_VOCAB=2`, `COMPASS_TOKENS_PER_YEAR=300M`, `SEED=42`. `LD_DATA_DIR` and `LD_TARGET_TOKENS_PER_YEAR` environment overrides exist for smoke tests and budget experiments.
- **A word is in the vocabulary if it reaches `MIN_WORD_PM` uses per million in at least `MIN_YEARS_FOR_VOCAB` (2) years.** Late arrivals (chatgpt, tiktok) are therefore in. In years where a word was not in use its vector is just the compass warm start: read presence from `data/vocab/year_counts.npz` before interpreting a position.
- **Vocab is shared across all years** — every year's embedding matrix has the same row order keyed by `vocab.json`. This is what makes alignment and drift comparison possible. Never re-build vocab per year or re-order rows.
- **A year is composed of multiple `CC-MAIN-YYYY-WW` snapshots** registered in `pipeline/snapshot_registry.py`. `TARGET_TOKENS_PER_YEAR` (1B) is split evenly across the year's snapshots, and each snapshot is filtered to `language_score >= LANGUAGE_SCORE_THRESHOLD` (0.65).
- **Stage 1 works per snapshot and is idempotent.** A snapshot is tokenized when `snap/{snapshot}.meta.json` exists and encoded when `snap/{snapshot}.npy.json` matches the vocabulary size; re-running skips finished ones. Each snapshot runs in its own child process that leaves with `os._exit` (the streaming reader can hang a normal interpreter shutdown, which deadlocked a process pool). If you change the tokenizer or filter, delete `data/tokens/snap/`.
- **One slice "epoch" is one sampled context per kept token, not every pair in the window.** `twec_full.py` runs `len(sampler) // BATCH_SIZE` batches per epoch, so three epochs see roughly a tenth of the pairs a classic word2vec epoch would.
- **Stage 2 loads a year's token ids into RAM** (4 bytes/token; subsampling is chunked so peak RAM stays near the array size); `GPUSkipGramSampler` then moves the subsampled token stream onto the GPU and draws batches directly in the train loop via `sample_batch` (no `DataLoader`). The map-style `SkipGramDataset` in `training/dataset.py` is legacy/unused.
- **SGNS implementation detail (`training/word2vec.py`):** two dense embedding tables (`center_embeddings`, `context_embeddings`) trained with dense `torch.optim.Adam`; only `center_embeddings.weight` is saved as the final per-year embedding. In TWEC, `context_embeddings` is frozen to the shared compass and only `center_embeddings` is trained per year.
- **Subsampling and the negative-sampling noise table are built inside `GPUSkipGramSampler.__init__`** (`training/dataset.py`) from `word_freqs`. The noise distribution is unigram^0.75 with `<UNK>` (id 0) zeroed out.
- **Determinism:** `set_seed(SEED)` is called at the top of `train_year` and sets `torch.backends.cudnn.deterministic = True`. Preserve this when editing the training loop.
- **Shared space comes from TWEC/compass, not Procrustes.** `scripts/twec_full.py` trains one shared context "compass" on all years combined, freezes it, then trains each year's word vectors against that frozen compass — so every year lands in one coordinate system *directly*, with no post-hoc alignment. Its output (`models/embeddings_twec_full/`) is copied into `models/aligned/` for the web export. `ANCHOR_YEAR` (2018) is still the drift *reference* (drift = cosine distance from 2018, summed over the other 11 years); 2013 is excluded from `YEARS`. The legacy path — independent per-year training (`run_training.py`) + orthogonal Procrustes (`run_analysis.py --align`, `analysis/alignment.py`) — remains in the repo but is **superseded** by TWEC. TWEC validated ~30% lower drift noise floor (0.14→0.10) and SNR 4.4→5.3× vs Procrustes, with equal-or-better intrinsic benchmarks.
- **Drift noise is frequency-driven.** Median consecutive-year cosine distance is ~0.25 at 2–4 uses per million and ~0.03 above 128 per million (the 2026 retrain at 3B tokens/year × 9 passes; it was ~0.50 and ~0.08 at 1B × 3), so raw total drift over-ranks rare words. Discovery on the site uses the changepoint score in `scripts/precompute_feed.py` (`min(within-before, within-after) − cross` over the 12×12 self-similarity matrix); `web/lib/journey.ts` mirrors it client-side. Keep the two in step.
- **`web/lib/insights.json` feeds the `/findings` page** (`scripts/precompute_insights.py`, ~13 KB, committed): words that multiplied after 2022 with unchanged meaning, words captured by a subject, frequency of hand-listed word families, and hand-picked words that did not move. Seeds, families and candidates are hand-written in the script; the numbers and neighbours are computed. Regenerate after a retrain.
- **`web/lib/years.json` feeds `/year` and `/year/[year]`** (`scripts/precompute_years.py`, ~57 KB, committed; reads `feed.json` for arrivals, so run it after `precompute_feed.py`): per year, the words that peaked, rose, fell, arrived and were last seen, plus a computed headline. The `SOURCES` list (spam / crawl / machine-prose sources, each with a few seed words) is hand-written in the script; which word gets which label is computed from that year's embedding. Regenerate after a retrain.
- **`web/lib/feed.json` is the other data file committed with the site** (~55 KB: per-year flips tagged world / prose / spam / crawl, new words, and the noise table). Regenerate it after any retrain.
- **About half of the sharpest breaks are the crawl changing, not English.** Patent texts and citation lists left Common Crawl around 2018, casino and pill pages grew, and software-written text appears from about 2017. `precompute_feed.py` tags these from hand-written word lists (`SPAM`, `PROSE`, `CRAWL_FROM`, `CRAWL_TO`); only `world` entries are language change.
- **The map (`precompute_tsne.py`) starts UMAP from the two principal axes.** The default spectral start did not finish in two hours at 633k points.
- **Web data is hosted on Vercel Blob, NOT git.** `precompute_*.py` emit per-word shards under `web/public/data/` (gitignored build intermediate); `scripts/pack_web_data.py` packs `vecs/` → `vecs.bin` (fixed 14400-byte stride in `space_index` row order) and `w/` → `neighbors.bin` + offset index. These plus `manifest.json`/`arith.bin`/`space.*` are uploaded to the **`language-drift-data` Blob store** under `data/vN/`; the client range-fetches one word's slice (`web/lib/data-source.ts`). To update after a retrain: re-pack, upload to a new `data/vN`, bump `NEXT_PUBLIC_DATA_BASE` / the `data-source.ts` default. Never commit `web/public/data`.

## Things that look off but aren't

- `pipeline/vocab.py` writes `"<UNK>"` at id 0 and starts real words at id 1. The training code expects id 0 to be `<UNK>` and explicitly zeros it out in subsampling/noise distributions — don't shift the ids.
- `training/dataset.py` lines 23–25 contain a dead loop (`for word, wid in ...: pass`). It's a no-op left in place; the real population happens in the next loop.
- `scripts/*.py` add the repo root to `sys.path` before importing — this is how `from config import ...` works without an installed package. Keep that prelude when adding new entry-point scripts.

## When editing

- Change to `config.py` → assume it affects every stage; check whether existing artifacts on disk are still valid before re-running downstream stages.
- Change to `pipeline/tokenizer.py` or the filter in `stream_and_tokenize` → all `_tokenized.txt.gz` and downstream artifacts become stale; document this if you ship the change.
- Change to vocab construction → embeddings from previous runs are no longer row-comparable; alignment and drift artifacts must be regenerated.
- `agents.md` and `README.md` describe the same pipeline at different audiences; keep them roughly in sync when behavior changes.
