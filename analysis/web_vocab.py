"""Which words go to the website, shared by every precompute_* script.

Frequencies are handled per million so nothing here depends on the per-year
token budget. Counts handed to the site are rescaled to "per billion tokens",
which is the unit the client has always assumed (it divides by 1000 to get
per million).
"""
import re

import numpy as np

from config import VOCAB_DIR, YEARS
from pipeline.vocab import load_vocab

MIN_PM_ANYWHERE = 0.5  # a word must reach this in at least one year (500 per 1B tokens)
PRESENT_PM = 0.2       # below this in a year, the word was not in use that year:
                       # its vector is the compass warm start, not a position
WORD_RE = re.compile(r"^[a-z]{2,20}$")


def load_web_vocab():
    """Returns (vocab, inv_vocab, per_billion [V, n_years] int64, pm [V, n_years], eligible_ids)."""
    vocab = load_vocab(VOCAB_DIR / "vocab.json")
    inv_vocab = {wid: w for w, wid in vocab.items()}
    yc = np.load(VOCAB_DIR / "year_counts.npz")
    if [int(y) for y in yc["years"]] != list(YEARS):
        raise SystemExit(f"year_counts.npz covers {list(yc['years'])}, config.YEARS is {list(YEARS)}; "
                         f"re-run --build-vocab.")
    pm = yc["counts"] / yc["totals"][None, :] * 1e6
    per_billion = np.rint(pm * 1000).astype(np.int64)
    max_pm = pm.max(axis=1)
    eligible = [
        wid for wid in range(1, len(vocab))
        if WORD_RE.match(inv_vocab[wid]) and max_pm[wid] >= MIN_PM_ANYWHERE
    ]
    return vocab, inv_vocab, per_billion, pm, np.array(eligible, dtype=np.int64)
