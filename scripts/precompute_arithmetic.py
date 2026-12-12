"""Precompute a stacked corpus of aligned embeddings for the /arith page.

The /arith page does brute-force cosine nearest-neighbor search over every
eligible word. To do that client-side it needs the full per-word matrix in
one fetch (rather than 19K small .bin files like /ternary uses).

Outputs:
  web/public/data/arith.bin    float32, shape [N_ELIGIBLE, 300]
                               row order matches space_index.json["words"]

For v1 we ship only the latest year (the canonical year for the demo
sushi - japan + germany ≈ "german food"). Add other years by parameterizing
ARITH_YEAR if temporal arithmetic becomes a feature.
"""
import json
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config import ALIGNED_DIR, TOKENS_DIR, VOCAB_DIR, YEARS
from analysis.web_vocab import load_web_vocab

WORD_RE = re.compile(r"^[a-z]{2,20}$")
OUT_DIR = Path(__file__).resolve().parent.parent / "web" / "public" / "data"
ARITH_YEAR = max(YEARS)


def is_clean(word: str) -> bool:
    return bool(WORD_RE.match(word))


def main() -> None:
    vocab, inv_vocab, freq_matrix, pm_matrix, eligible_ids = load_web_vocab()
    vocab_size = len(vocab)
    max_freq = freq_matrix.max(axis=1)
    print(f"eligible words: {len(eligible_ids):,}")

    print(f"loading aligned/{ARITH_YEAR}.npy...")
    emb = np.load(ALIGNED_DIR / f"{ARITH_YEAR}.npy").astype(np.float32)
    corpus = emb[eligible_ids]
    print(f"corpus shape: {corpus.shape}")

    out_path = OUT_DIR / "arith.bin"
    corpus.tofile(out_path)
    size_mb = out_path.stat().st_size / 1e6
    print(f"wrote {out_path} ({size_mb:.1f} MB)")

    # Sanity-check that word order matches space_index.json (same filter)
    idx_path = OUT_DIR / "space_index.json"
    if idx_path.exists():
        idx = json.loads(idx_path.read_text())
        expected_words = [inv_vocab[wid] for wid in eligible_ids.tolist()]
        if idx["words"] != expected_words:
            print(
                f"WARNING: space_index.json word order differs from arith.bin.\n"
                f"  /arith will be incorrect — regenerate both with the same eligibility filter.",
                file=sys.stderr,
            )
        else:
            print(f"verified: word order matches space_index.json ({len(expected_words):,} words)")


if __name__ == "__main__":
    main()
