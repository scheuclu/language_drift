"""Data for /reel, the tap-through recap: one word per card, before and after.

    uv run python scripts/precompute_reel.py [--data web/public/data/packed]

Reads the packed site data (vecs.bin, space_index.json, space_freq.bin) and
writes web/lib/reel.json (small, committed). The words in WORDS are chosen by
hand. Everything shown about them is computed here:

  year   the first year of the word's second period, by the same changepoint
         score as scripts/precompute_feed.py
  from   the three common words that were closest before and are clearly
         less close after
  to     the three common words that are closest after and were clearly
         less close before (a word that did not exist before counts as new)
  pm     uses per million words, per year

A word is dropped, with a message, if it is not in use in all twelve years, has
fewer than three neighbours on either side, or if its three new neighbours are
not all among its closest six (the old company still dominates).
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from config import EMBEDDING_DIM, YEARS  # noqa: E402
from scripts.precompute_feed import MIN_SIDE, PRESENT_PM, SPAM, find, related  # noqa: E402

YEARS = list(YEARS)
LANDMARK_PM = 8.0     # neighbours are drawn from words this common in the period
MIN_GAP = 0.08        # a neighbour must be this much closer in its own period
K = 3
MAX_RANK = 6          # all three new neighbours must be among the word's closest six

# Hand-picked. The reel shows a subset; the rest are kept so the page can be
# re-cut without a re-run.
WORDS = [
    "zoom", "lockdown", "corona", "donald", "alexa",
    "telegram", "discord", "slack",
    "wallet", "ripple", "tether", "token", "ledger", "solana", "doge",
    "avalanche", "terra", "luna", "sol",
    "gpt", "copilot", "claude", "testament",
]


def unit(x):
    return x / (np.linalg.norm(x, axis=-1, keepdims=True) + 1e-9)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=ROOT / "web" / "public" / "data" / "packed")
    ap.add_argument("--out", type=Path, default=ROOT / "web" / "lib" / "reel.json")
    args = ap.parse_args()

    ny = len(YEARS)
    words = json.load(open(find(args.data, "space_index.json")))["words"]
    n = len(words)
    ix = {w: i for i, w in enumerate(words)}
    V = unit(np.array(np.memmap(find(args.data, "vecs.bin"), dtype="<f4", mode="r",
                                shape=(n, ny, EMBEDDING_DIM))))
    F = np.fromfile(find(args.data, "space_freq.bin"), dtype="<f4").reshape(ny, n).T
    present = F >= PRESENT_PM

    def turn(i):
        """First year index of the second period (the feed's changepoint score)."""
        S = V[i] @ V[i].T
        best, bk = -1.0, 0
        for k in range(MIN_SIDE, ny - MIN_SIDE + 1):
            nb = ny - k
            wa = (S[:k, :k].sum() - k) / (k * (k - 1))
            wb = (S[k:, k:].sum() - nb) / (nb * (nb - 1))
            sc = min(wa, wb) - S[:k, k:].mean()
            if sc > best:
                best, bk = sc, k
        return bk, best

    def side(i, k, own, other):
        """Common words of the `own` period closest to word i then, and less close in `other`."""
        pool = np.where(present[:, own].all(1) & (F[:, own].mean(1) >= LANDMARK_PM))[0]
        me_own, me_other = unit(V[i, own].mean(0)), unit(V[i, other].mean(0))
        s_own = unit(V[pool][:, own].mean(1)) @ me_own
        s_other = unit(V[pool][:, other].mean(1)) @ me_other
        there = present[pool][:, other].all(1)   # was the neighbour in use in the other period?
        out, rank = [], 0
        for j in np.argsort(-s_own)[:80]:
            w = words[pool[j]]
            if w in SPAM or related(w, words[i]) or any(related(w, o["w"]) for o in out):
                continue
            rank += 1
            if there[j] and s_own[j] - s_other[j] < MIN_GAP:
                continue
            out.append({"w": w, "rank": rank, "own": round(float(s_own[j]), 2),
                        "other": round(float(s_other[j]), 2) if there[j] else None})
            if len(out) == K:
                break
        return out

    flips = {}
    for w in WORDS:
        if w not in ix:
            print(f"{w}: not in the site vocabulary, dropped")
            continue
        i = ix[w]
        if not present[i].all():
            print(f"{w}: below {PRESENT_PM} per million in some year, dropped")
            continue
        k, score = turn(i)
        before, after = slice(0, k), slice(k, ny)
        frm, to = side(i, k, before, after), side(i, k, after, before)
        if len(frm) < K or len(to) < K:
            print(f"{w}: fewer than {K} neighbours on one side, dropped")
            continue
        # The claim "it keeps new company" needs that company to be the closest,
        # not merely closer than before.
        if to[-1]["rank"] > MAX_RANK:
            print(f"{w}: {to[-1]['w']} is only its neighbour no. {to[-1]['rank']} from {YEARS[k]} "
                  f"(old company still closer), dropped")
            continue
        same = float(unit(V[i, before].mean(0)) @ unit(V[i, after].mean(0)))
        flips[w] = {
            "w": w, "year": YEARS[k], "score": round(float(score), 3), "same": round(same, 2),
            "from": [x["w"] for x in frm], "to": [x["w"] for x in to],
            # similarity of each neighbour to the word: [before, after]; None = neighbour not yet in use
            "fromSim": [[x["own"], x["other"]] for x in frm],
            "toSim": [[x["other"], x["own"]] for x in to],
            "pm": [round(float(x), 2) for x in F[i]],
        }
        print(f"{w:10s} {YEARS[k]} score {score:.2f} same {same:.2f}  "
              f"{', '.join(flips[w]['from'])} -> {', '.join(flips[w]['to'])}  "
              f"[ranks {[x['rank'] for x in to]}] pm {F[i, k - 1]:.1f} -> {F[i, k]:.1f} (2025: {F[i, -1]:.1f})")

    out = {"years": YEARS, "nWords": n, "flips": flips}
    args.out.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {args.out} ({args.out.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
