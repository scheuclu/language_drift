"""Year-to-year movement by frequency band, for one embeddings directory.

For every word and every pair of consecutive years, take the cosine distance
between the word's two vectors, and bin it by the word's frequency (geometric
mean of the two years, per million). Most words do not change meaning in a
given year, so each band's median is that band's noise floor. This is the
number to beat when changing the token budget or the training recipe.

    uv run python scripts/noise_table.py models/DIR [--years 2019 2020 2021]

Writes DIR/noise_table.json and prints the table.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config import VOCAB_DIR, YEARS  # noqa: E402

EDGES = [0, 0.5, 1, 2, 4, 8, 16, 32, 64, 128, 256, 1e12]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("dir", type=Path)
    ap.add_argument("--years", type=int, nargs="+")
    a = ap.parse_args()

    yc = np.load(VOCAB_DIR / "year_counts.npz")
    count_years = [int(y) for y in yc["years"]]
    years = a.years or [y for y in YEARS if (a.dir / f"{y}.npy").exists()]
    pm = yc["counts"] / yc["totals"][None, :] * 1e6

    steps, freqs = [], []
    for y0, y1 in zip(years, years[1:]):
        A = np.load(a.dir / f"{y0}.npy")
        B = np.load(a.dir / f"{y1}.npy")
        A = A / (np.linalg.norm(A, axis=1, keepdims=True) + 1e-9)
        B = B / (np.linalg.norm(B, axis=1, keepdims=True) + 1e-9)
        steps.append(1 - (A * B).sum(1))
        freqs.append(np.sqrt(pm[:, count_years.index(y0)] * pm[:, count_years.index(y1)]))
    s = np.concatenate([x[1:] for x in steps])  # drop <UNK>
    g = np.concatenate([x[1:] for x in freqs])

    table = []
    print(f"{a.dir}  years {years}")
    print(f"{'per million':>14} {'n':>9} {'median':>8} {'p90':>8}")
    for lo, hi in zip(EDGES, EDGES[1:]):
        m = (g >= lo) & (g < hi)
        if m.sum() < 50:
            continue
        row = {"pm": lo, "n": int(m.sum()), "median": round(float(np.median(s[m])), 3),
               "p90": round(float(np.percentile(s[m], 90)), 3)}
        table.append(row)
        print(f"{str(lo) + '+':>14} {row['n']:>9} {row['median']:>8.3f} {row['p90']:>8.3f}")
    (a.dir / "noise_table.json").write_text(json.dumps({"years": years, "table": table}, indent=1))


if __name__ == "__main__":
    main()
