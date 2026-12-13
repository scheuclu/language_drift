"""Precompute 2D UMAP projection of aligned embeddings across all years.

Concatenates every (year, eligible_word) vector into one matrix and runs a
single UMAP fit so the layout is shared across years. A word's yearly
positions then trace a coherent trajectory through the same 2D space.

Outputs (under web/public/data/):
  space.bin            float32, shape [N_YEARS, N_ELIGIBLE, 2], normalized to [-1, 1]
  space_index.json     { words: [...], years: [...], n_words, bbox }

Re-run after retraining: input is models/aligned/{year}.npy, same eligible-word
filter as the other precompute_*.py scripts so the indexed words stay aligned
across all data shards.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config import ALIGNED_DIR, TOKENS_DIR, VOCAB_DIR, YEARS, WEB_DATA_DIR
from analysis.web_vocab import load_web_vocab

WORD_RE = re.compile(r"^[a-z]{2,20}$")
OUT_DIR = WEB_DATA_DIR

UMAP_N_NEIGHBORS = 30
UMAP_MIN_DIST = 0.08
UMAP_METRIC = "cosine"
# random_state=None lets UMAP run multi-threaded (n_jobs=-1). A fixed seed forces
# single-threaded execution, which is ~5x slower at this point count. The layout
# is then not bit-reproducible run-to-run — fine for a shipped one-off viz.
RANDOM_STATE = None


def is_clean(word: str) -> bool:
    return bool(WORD_RE.match(word))


def main() -> None:
    vocab, inv_vocab, freq_matrix, pm_matrix, eligible_ids = load_web_vocab()
    vocab_size = len(vocab)
    max_freq = freq_matrix.max(axis=1)
    print(f"eligible words: {len(eligible_ids):,}")

    eligible_words = [inv_vocab[wid] for wid in eligible_ids.tolist()]

    print("loading aligned embeddings...")
    all_embeds = np.stack(
        [np.load(ALIGNED_DIR / f"{year}.npy") for year in YEARS]
    ).astype(np.float32)

    n_years = len(YEARS)
    n_words = len(eligible_ids)
    combined = np.empty((n_years * n_words, all_embeds.shape[-1]), dtype=np.float32)
    for yi in range(n_years):
        combined[yi * n_words : (yi + 1) * n_words] = all_embeds[yi, eligible_ids, :]
    print(f"combined for UMAP: {combined.shape}")

    print(
        f"fitting UMAP (n_components=2, n_neighbors={UMAP_N_NEIGHBORS}, "
        f"min_dist={UMAP_MIN_DIST}, metric={UMAP_METRIC})..."
    )
    import umap  # type: ignore

    # Start from the two principal axes. UMAP's default spectral start did not
    # finish in over two hours at 633k points (12 years x 52k words).
    rng = np.random.default_rng(0)
    sample = combined[rng.choice(len(combined), min(len(combined), 200_000), replace=False)]
    mean = sample.mean(axis=0)
    _, _, vt = np.linalg.svd(sample - mean, full_matrices=False)
    start = (combined - mean) @ vt[:2].T
    start = (start / start.std(axis=0).max() * 10.0).astype(np.float32)

    reducer = umap.UMAP(
        n_components=2,
        init=start,
        n_neighbors=UMAP_N_NEIGHBORS,
        min_dist=UMAP_MIN_DIST,
        metric=UMAP_METRIC,
        random_state=RANDOM_STATE,
        n_jobs=-1,
        verbose=True,
        low_memory=True,
    )
    coords = reducer.fit_transform(combined).astype(np.float32)

    cmin = coords.min(axis=0)
    cmax = coords.max(axis=0)
    span = (cmax - cmin).max()
    center = (cmax + cmin) / 2
    coords = (coords - center) / (span / 2)

    coords = coords.reshape(n_years, n_words, 2)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bin_path = OUT_DIR / "space.bin"
    coords.tofile(bin_path)
    print(f"wrote {bin_path} ({coords.nbytes / 1e6:.1f} MB)")

    idx_path = OUT_DIR / "space_index.json"
    with open(idx_path, "w") as f:
        json.dump(
            {
                "words": eligible_words,
                "years": list(YEARS),
                "n_words": n_words,
                "bbox": {
                    "min": coords.reshape(-1, 2).min(axis=0).tolist(),
                    "max": coords.reshape(-1, 2).max(axis=0).tolist(),
                },
            },
            f,
        )
    print(f"wrote {idx_path}")


if __name__ == "__main__":
    main()
