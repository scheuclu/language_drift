"""Precompute the "what flipped, and when" feed for the web landing page.

For every word we take its 12x12 year-by-year self-similarity matrix and look
for the split year k that best separates it into two regimes: years that agree
with each other before k, years that agree with each other after k, and low
agreement across. The score is

    min(within_before, within_after) - cross

Raw cosine drift is dominated by sampling noise for rare words (a word at
2-4 per million moves ~0.5 cosine year to year from noise alone), and noise
never forms two stable blocks, so this score is what makes unsupervised
discovery usable.

Reads the packed web data (vecs.bin, space_index.json, space_freq.bin) and
writes one small JSON that is committed with the site:

    web/lib/feed.json

Usage:
    uv run python scripts/precompute_feed.py --data web/public/data/packed
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config import EMBEDDING_DIM, YEARS  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PER_YEAR = 24          # feed entries kept per split year
MIN_SIDE = 2           # a regime needs at least this many years
MIN_FREQ_PM = 3.0      # mean per-million frequency in the "after" regime
LANDMARK_FREQ_PM = 8.0 # neighbours are drawn from words common enough to be stable
# Common Crawl is not only English changing: part of what "moves" is the web
# itself filling with casino/pharma spam and, from 2023, machine-written prose.
# Tag those flips by where the word landed so the site can say so.
SPAM = {"casino", "casinos", "pokies", "spins", "wagering", "betting", "roulette",
        "blackjack", "slot", "slots", "pills", "erectile", "gummies", "viagra",
        "cialis", "lottery", "jackpot", "gambling", "bonus", "poker", "replica",
        "dating", "thc", "cbd", "ira", "metals", "essay", "dissertation", "hack"}
PROSE = {"enhancing", "enhances", "crucial", "unparalleled", "enduring", "embark",
         "uncover", "likewise", "additionally", "furthermore", "nonetheless",
         "utilize", "leveraging", "moreover", "pivotal", "seamless", "realm",
         "delve", "intricate", "elevate", "foster", "fostering", "showcasing"}


def tag(to: list[str]) -> str:
    if sum(w in SPAM for w in to) >= 1:
        return "spam"
    if sum(w in PROSE for w in to) >= 2:
        return "prose"
    return "world"


PRESENT_PM = 0.2       # mirrors analysis/web_vocab.py: below this a word was not in use
ARRIVALS_PER_YEAR = 14
NOISE_EDGES = [0, 0.5, 1, 2, 4, 8, 16, 32, 64, 128, 256, 1e12]


def find(data: Path, name: str) -> Path:
    for p in (data / name, data.parent / name):
        if p.exists():
            return p
    raise FileNotFoundError(f"{name} not found in {data} or its parent")


def related(a: str, b: str) -> bool:
    """Morphological near-duplicates (delve/delves) make dull neighbours."""
    if a == b:
        return True
    s, l = sorted((a, b), key=len)
    return len(s) >= 4 and l.startswith(s[: max(4, len(s) - 1)])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=ROOT / "web" / "public" / "data" / "packed")
    ap.add_argument("--out", type=Path, default=ROOT / "web" / "lib" / "feed.json")
    args = ap.parse_args()

    ny = len(YEARS)
    words = json.load(open(find(args.data, "space_index.json")))["words"]
    n = len(words)
    V = np.array(np.memmap(find(args.data, "vecs.bin"), dtype="<f4", mode="r",
                           shape=(n, ny, EMBEDDING_DIM)))
    V /= np.linalg.norm(V, axis=2, keepdims=True) + 1e-9
    F = np.fromfile(find(args.data, "space_freq.bin"), dtype="<f4").reshape(ny, n).T

    # --- noise model: median consecutive-year distance by frequency band ---
    step = 1 - np.einsum("nyd,nyd->ny", V[:, :-1], V[:, 1:])
    g = np.sqrt(F[:, :-1] * F[:, 1:]).ravel()
    s = step.ravel()
    noise = []
    for a, b in zip(NOISE_EDGES, NOISE_EDGES[1:]):
        m = (g >= a) & (g < b)
        if m.sum() > 50:
            noise.append({"pm": a, "median": round(float(np.median(s[m])), 3),
                          "p90": round(float(np.percentile(s[m], 90)), 3)})

    # --- presence: a word's vector only means something in years it was used ---
    present = F >= PRESENT_PM
    always = present.all(1)
    first = np.where(present.any(1), present.argmax(1), ny)

    # --- changepoint score (words in use the whole period) ---
    S = np.einsum("nyd,nzd->nyz", V, V)
    best = np.full(n, -1.0)
    bk = np.zeros(n, dtype=int)
    for k in range(MIN_SIDE, ny - MIN_SIDE + 1):
        nb = ny - k
        wa = (S[:, :k, :k].sum((1, 2)) - k) / (k * (k - 1))
        wb = (S[:, k:, k:].sum((1, 2)) - nb) / (nb * (nb - 1))
        sc = np.minimum(wa, wb) - S[:, :k, k:].mean((1, 2))
        m = (sc > best) & always
        best[m], bk[m] = sc[m], k

    # --- landmarks for before/after neighbours ---
    lm_idx = np.where((F.mean(1) >= LANDMARK_FREQ_PM) & always)[0]
    L = V[lm_idx].mean(1)
    L /= np.linalg.norm(L, axis=1, keepdims=True) + 1e-9

    def contrast(i: int, k: int):
        pre = V[i, :k].mean(0)
        post = V[i, k:].mean(0)
        sp, sq = L @ (pre / np.linalg.norm(pre)), L @ (post / np.linalg.norm(post))

        def pick(a, b):
            out = []
            for j in np.argsort(-(a - 0.5 * b)):
                w = words[lm_idx[j]]
                if related(w, words[i]) or any(related(w, o) for o in out):
                    continue
                out.append(w)
                if len(out) == 4:
                    break
            return out

        return pick(sp, sq), pick(sq, sp)

    years = []
    for k in range(MIN_SIDE, ny - MIN_SIDE + 1):
        cand = np.where(bk == k)[0]
        cand = cand[F[cand, k:].mean(1) >= MIN_FREQ_PM]
        cand = cand[np.argsort(-best[cand])][:PER_YEAR]
        items = []
        for i in cand:
            before, after = contrast(int(i), k)
            items.append({"w": words[i], "s": round(float(best[i]), 3),
                          "from": before, "to": after, "t": tag(after)})
        # Words that were not in use before this year and stayed afterwards.
        born = np.where((first == k) & present[:, k:].all(1))[0]
        born = born[np.argsort(-F[born, k:].mean(1))][:ARRIVALS_PER_YEAR]
        arrivals = []
        for i in born:
            post = V[i, k:].mean(0)
            sims = L @ (post / np.linalg.norm(post))
            near = []
            for j in np.argsort(-sims):
                w = words[lm_idx[j]]
                if related(w, words[i]) or any(related(w, o) for o in near):
                    continue
                near.append(w)
                if len(near) == 3:
                    break
            arrivals.append({"w": words[i], "to": near})
        years.append({"year": YEARS[k], "words": items, "arrivals": arrivals})

    out = {"years": years, "noise": noise}
    args.out.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {args.out} ({args.out.stat().st_size:,} bytes)")
    for y in years:
        print(y["year"], ", ".join(
            f"{it['w']} ({'/'.join(it['from'][:2])} -> {'/'.join(it['to'][:2])})"
            for it in y["words"] if it["t"] != "spam"))
        if y["arrivals"]:
            print("   new:", ", ".join(it["w"] for it in y["arrivals"]))


if __name__ == "__main__":
    main()
