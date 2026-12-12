import json
from collections import Counter
from pathlib import Path

import numpy as np

from config import MAX_VOCAB_SIZE, MIN_WORD_PM, MIN_YEARS_FOR_VOCAB, YEARS


def load_year_freqs(freq_dir: Path, years: list[int]) -> dict[int, dict[str, int]]:
    out = {}
    for year in years:
        freq_path = freq_dir / f"{year}_freqs.json"
        if not freq_path.exists():
            raise FileNotFoundError(f"Missing frequency file: {freq_path}")
        with open(freq_path) as f:
            out[year] = json.load(f)
    return out


def build_shared_vocab(
    freq_dir: Path,
    years: list[int] | None = None,
) -> dict[str, int]:
    """One vocabulary for all years.

    A word is in if it reaches MIN_WORD_PM uses per million in at least
    MIN_YEARS_FOR_VOCAB years. The threshold is per million, not a raw count,
    so it does not move when the per-year token budget changes. With
    MIN_YEARS_FOR_VOCAB well below the number of years, words that arrive late
    (or die early) are kept; the per-year counts written by `save_year_counts`
    say in which years a word's vector means anything.
    """
    years = years or YEARS
    year_presence: Counter[str] = Counter()
    total_freq: Counter[str] = Counter()

    # One year in memory at a time: at 3B tokens a year's raw counts are a
    # multi-GB dict, and twelve of them at once do not fit a 50 GB pod.
    for year in years:
        freqs = load_year_freqs(freq_dir, [year])[year]
        min_count = MIN_WORD_PM * sum(freqs.values()) / 1e6
        for word, count in freqs.items():
            if count >= min_count:
                year_presence[word] += 1
                total_freq[word] += count
        del freqs

    candidates = [w for w, n in year_presence.items() if n >= MIN_YEARS_FOR_VOCAB]
    candidates.sort(key=lambda w: (-total_freq[w], w))  # ties broken by spelling: deterministic
    candidates = candidates[:MAX_VOCAB_SIZE]

    vocab = {"<UNK>": 0}
    for i, word in enumerate(candidates, start=1):
        vocab[word] = i
    return vocab


def save_year_counts(vocab: dict[str, int], freq_dir: Path, out_path: Path,
                     years: list[int] | None = None) -> np.ndarray:
    """[V, n_years] int64 raw counts, row order = vocab ids, plus per-year totals.

    This is the presence record: a word with a near-zero count in a year was
    not in use, and its vector for that year is just its warm start.
    """
    years = years or YEARS
    counts = np.zeros((len(vocab), len(years)), dtype=np.int64)
    totals = np.zeros(len(years), dtype=np.int64)
    for j, year in enumerate(years):
        freqs = load_year_freqs(freq_dir, [year])[year]
        totals[j] = sum(freqs.values())
        for word, i in vocab.items():
            if i:
                counts[i, j] = freqs.get(word, 0)
        del freqs
    out_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez(out_path, counts=counts, totals=totals, years=np.array(years))
    return counts


def save_vocab(vocab: dict[str, int], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w") as f:
        json.dump(vocab, f)


def load_vocab(path: Path) -> dict[str, int]:
    with open(path) as f:
        return json.load(f)
