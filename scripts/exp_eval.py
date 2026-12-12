"""Compare training recipes on signal-to-noise, not on noise alone.

Year-to-year distance by itself can be gamed: fewer updates leave every year
closer to the shared warm start, which lowers the "noise" and real change
alike. What matters is how far a real shift stands out above the movement of
ordinary words of the same frequency.

For each run directory this prints
  - the noise table (median step per frequency band), and
  - for words known to have shifted between two years (default: the 2019->2020
    pandemic vocabulary), step / band-median, i.e. how many "noise units" the
    shift is worth, plus the same words' 2020->2021 step as a stability check.

    uv run python scripts/exp_eval.py models/exp_noise/A models/exp_noise/B ...
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config import VOCAB_DIR  # noqa: E402
from pipeline.vocab import load_vocab  # noqa: E402

EDGES = [0, 0.5, 1, 2, 4, 8, 16, 32, 64, 128, 256, 1e12]
SHIFTED = ["lockdown", "lockdowns", "zoom", "distancing", "pandemic", "quarantine", "quarantined",
           "mask", "masks", "corona", "outbreak", "curbside", "contactless", "furlough",
           "furloughed", "ventilators", "sanitizer", "isolating", "unprecedented", "remote",
           "virtual", "webinar", "essential", "tracing", "asymptomatic"]
PROBE = ["lockdown", "zoom", "mask", "tiktok"]


def unit(M):
    return M / (np.linalg.norm(M, axis=1, keepdims=True) + 1e-9)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("dirs", type=Path, nargs="+")
    ap.add_argument("--years", type=int, nargs=3, default=[2019, 2020, 2021])
    a = ap.parse_args()
    y0, y1, y2 = a.years

    vocab = load_vocab(VOCAB_DIR / "vocab.json")
    words = [None] * len(vocab)
    for w, i in vocab.items():
        words[i] = w
    yc = np.load(VOCAB_DIR / "year_counts.npz")
    cy = [int(y) for y in yc["years"]]
    pm = yc["counts"] / yc["totals"][None, :] * 1e6
    g01 = np.sqrt(pm[:, cy.index(y0)] * pm[:, cy.index(y1)])
    band = np.digitize(g01, EDGES[1:-1])

    summary = {}
    for d in a.dirs:
        E = {y: unit(np.load(d / f"{y}.npy")) for y in a.years}
        s01 = 1 - (E[y0] * E[y1]).sum(1)
        s12 = 1 - (E[y1] * E[y2]).sum(1)
        med = np.array([np.median(s01[1:][band[1:] == b]) if (band[1:] == b).sum() > 50 else np.nan
                        for b in range(len(EDGES) - 1)])
        print(f"\n===== {d}")
        print("noise (median step by band, per million):  " +
              "  ".join(f"{EDGES[b]:g}+:{med[b]:.3f}" for b in range(len(med)) if not np.isnan(med[b])))
        rows = []
        for w in SHIFTED:
            i = vocab.get(w)
            if i is None or g01[i] < 0.5:
                continue
            rows.append((w, g01[i], s01[i], med[band[i]], s01[i] / med[band[i]], s12[i]))
        print(f"{'word':<14}{'pm':>7}{'step':>7}{'noise':>7}{'ratio':>7}{'next yr':>9}")
        for w, f, s, m, r, n in rows:
            print(f"{w:<14}{f:>7.1f}{s:>7.3f}{m:>7.3f}{r:>7.2f}{n:>9.3f}")
        ratios = np.array([r[4] for r in rows])
        after = np.array([r[5] / r[3] for r in rows])
        print(f"median ratio {np.median(ratios):.2f} | mean {ratios.mean():.2f} | "
              f"next-year step / noise, median {np.median(after):.2f}  ({len(rows)} words)")
        for w in PROBE:
            i = vocab.get(w)
            if i is None:
                continue
            nn = lambda y: [words[j] for j in np.argsort(-(E[y] @ E[y][i]))[1:7]]  # noqa: E731
            print(f"  {w}: {y0} {nn(y0)} | {y1} {nn(y1)}")
        summary[str(d)] = {"noise": [None if np.isnan(x) else round(float(x), 3) for x in med],
                           "median_ratio": round(float(np.median(ratios)), 2),
                           "mean_ratio": round(float(ratios.mean()), 2),
                           "after_ratio": round(float(np.median(after)), 2)}
    print("\n" + json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
