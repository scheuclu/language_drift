"""Findings page data: patterns across many words, not one word at a time.

    uv run python scripts/precompute_insights.py [--data web/public/data/packed]

Reads the packed site data (vecs.bin, space_index.json, space_freq.bin) and
writes web/lib/insights.json (small, committed). Four kinds of finding:

  machine   words that multiplied after 2022 while keeping their meaning
  captured  words pulled towards a topic (crypto, the pandemic, AI, ...)
  tides     families of words whose frequency rose and fell together
  stayed    words one might expect to have changed that did not

The topic seeds, word families and the "stayed" candidates are hand-written
below. Everything shown about them (frequencies, similarities, neighbours) is
computed, and a candidate that fails its test is dropped.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from config import EMBEDDING_DIM, YEARS  # noqa: E402
from scripts.precompute_feed import SPAM, find, related  # noqa: E402

YEARS = list(YEARS)
EARLY = slice(0, 3)            # 2014-2016
LATE = slice(len(YEARS) - 3, len(YEARS))
LANDMARK_PM = 8.0              # neighbours are drawn from words this common

# --- machine prose -----------------------------------------------------------
BASE_YEAR = 2022               # last year before chat models were in wide use
MACHINE_MIN_PM = 5.0           # per million in the final year
MACHINE_MIN_RATIO = 3.0        # final year / base year
MACHINE_MIN_SAME = 0.5         # cosine between base-year and final-year vectors
MACHINE_SKIP = {"ai", "generative"}   # topics, not style

# --- captured ----------------------------------------------------------------
# (id, title, seed words, years the topic was at full strength, note)
TOPICS = [
    ("ai", "AI", ["chatgpt", "openai", "llms", "chatbot"], (2023, 2025)),
    ("crypto", "Crypto", ["bitcoin", "crypto", "ethereum", "blockchain"], (2021, 2025)),
    ("pandemic", "The pandemic", ["pandemic", "covid", "coronavirus", "lockdown"], (2020, 2022)),
    ("casino", "Casinos", ["casino", "slots", "jackpot", "betting"], (2021, 2025)),
]
CAPTURE_MIN_GAIN = 0.25
CAPTURE_MIN_PM = 2.0
CAPTURE_MIN_EARLY_PM = 1.0   # an old word: in real use before the subject existed
CAPTURE_PER_TOPIC = 14
# Read by hand and removed: the score is high but the neighbours show another cause.
CAPTURE_SKIP = {"bsc", "aud", "fs", "jasper", "faucet", "whales", "webp", "reels"}

# --- tides -------------------------------------------------------------------
FAMILIES = [
    ("rose", "Casino pages", ["casino", "casinos", "slots", "roulette", "blackjack", "jackpot", "spins"]),
    ("rose", "Dating pages", ["dating", "singles", "hookup", "personals", "matchmaking"]),
    ("rose", "Essay mills", ["essay", "essays", "dissertation", "thesis"]),
    ("rose", "Pill pages", ["viagra", "cialis", "pills", "erectile", "enlargement", "suppressant"]),
    ("rose", "CBD", ["cbd", "hemp", "thc", "gummies"]),
    ("rose", "Rock crushers", ["crusher", "crushers", "crushing", "quarry"]),
    ("rose", "Dumpster rental", ["dumpster", "dumpsters"]),
    ("rose", "Wiring diagrams", ["wiring", "diagram", "fuse"]),
    ("left", "Baseball reports", ["inning", "innings", "rbis", "shortstop", "bullpen", "baseman", "outfielder", "strikeouts"]),
    ("left", "2012 politics", ["romney", "boehner", "gingrich", "palin", "obamacare"]),
    ("left", "Patent texts", ["embodiment", "embodiments", "plurality", "invention", "apparatus", "wherein"]),
    ("left", "Newswire datelines", ["calif", "tenn", "fla", "ariz", "colo", "conn", "minn"]),
    ("event", "The pandemic", ["pandemic", "covid", "lockdown", "quarantine", "distancing"]),
    ("event", "Crypto", ["bitcoin", "crypto", "ethereum", "blockchain", "nft"]),
    ("event", "AI", ["ai", "chatgpt", "generative", "openai", "llms"]),
    ("event", "Brexit", ["brexit"]),
]

# --- stayed ------------------------------------------------------------------
# (word, the sense one might expect it to have picked up)
STAYED = [
    ("karen", "the insult"),
    ("prompt", "instructions to a chat model"),
    ("transformer", "the neural network"),
    ("hallucination", "a chat model's invention"),
    ("slop", "machine-made filler"),
    ("ghost", "ending contact without a word"),
    ("cancel", "public shunning"),
    ("boomer", "the dismissal"),
    ("snowflake", "the insult"),
    ("catfish", "a fake online identity"),
    ("salty", "bitter about losing"),
    ("woke", "politically alert"),
    ("stan", "an obsessive fan"),
    ("shade", "a sly insult"),
    ("cooked", "done for"),
    ("toxic", "of people and relationships"),
]
STAYED_MIN_SAME = 0.75         # cosine between the early and late mean vectors


def unit(x):
    return x / (np.linalg.norm(x, axis=-1, keepdims=True) + 1e-9)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=ROOT / "web" / "public" / "data" / "packed")
    ap.add_argument("--out", type=Path, default=ROOT / "web" / "lib" / "insights.json")
    args = ap.parse_args()

    ny = len(YEARS)
    words = json.load(open(find(args.data, "space_index.json")))["words"]
    n = len(words)
    ix = {w: i for i, w in enumerate(words)}
    V = np.array(np.memmap(find(args.data, "vecs.bin"), dtype="<f4", mode="r",
                           shape=(n, ny, EMBEDDING_DIM)))
    V = unit(V)
    F = np.fromfile(find(args.data, "space_freq.bin"), dtype="<f4").reshape(ny, n).T
    present = F >= 0.2
    always = present.all(1)
    landmark = np.where(always & (F.mean(1) >= LANDMARK_PM))[0]
    r1 = lambda a: [round(float(x), 2) for x in a]  # noqa: E731

    def span(a, b):
        return slice(YEARS.index(a), YEARS.index(b) + 1)

    def contrast(before, after, lm_before, lm_after, skip, k=3):
        """Landmarks that were close in one period and are not in the other."""
        sb, sa = lm_before @ before, lm_after @ after

        def pick(sim, other):
            out = []
            for j in np.argsort(-sim)[:60]:
                w = words[landmark[j]]
                if sim[j] - other[j] < 0.08 or related(w, skip) or any(related(w, o) for o in out):
                    continue
                out.append(w)
                if len(out) == k:
                    break
            return out

        return pick(sb, lm_before @ after), pick(sa, lm_after @ before)

    def nearest(i, yi, k=4):
        s = V[landmark, yi] @ V[i, yi]
        out = []
        for j in np.argsort(-s):
            w = words[landmark[j]]
            if related(w, words[i]) or any(related(w, o) for o in out):
                continue
            out.append(w)
            if len(out) == k:
                break
        return out

    # --- machine prose ---
    b, e = YEARS.index(BASE_YEAR), ny - 1
    ratio = (F[:, e] + 0.05) / (F[:, b] + 0.05)
    same = np.einsum("nd,nd->n", V[:, b], V[:, e])
    cand = np.where(always & (F[:, e] >= MACHINE_MIN_PM) & (ratio >= MACHINE_MIN_RATIO)
                    & (same >= MACHINE_MIN_SAME))[0]
    machine = []
    for i in cand[np.argsort(-ratio[cand])]:
        w = words[i]
        near = nearest(i, e, 6)
        if w in MACHINE_SKIP or w in SPAM or any(x in SPAM for x in near):
            continue
        if any(related(w, m["w"]) for m in machine):
            continue
        machine.append({"w": w, "pm": r1(F[i]), "x": round(float(ratio[i]), 1)})
    ids = [ix[m["w"]] for m in machine]
    # "rest" holds the words after the 36 steepest, in the same shape, so a
    # visual can show all of them.
    machine_out = {"base": BASE_YEAR, "words": machine[:36], "rest": machine[36:],
                   "n": len(machine), "sum": r1(F[ids].sum(0))}
    print(f"machine: {len(machine)} words; combined pm {machine_out['sum']}")
    print("   ", ", ".join(f"{m['w']} x{m['x']}" for m in machine[:40]))

    # --- captured ---
    early = unit(V[:, EARLY].mean(1))
    late3 = unit(V[:, LATE].mean(1))
    # Score every word against every subject first; a word belongs to the
    # subject it moved towards most.
    scored, centres = [], []
    for tid, title, seeds, (ya, yb) in TOPICS:
        sp = span(ya, yb)
        late = unit(V[:, sp].mean(1))
        C = unit(late[[ix[s] for s in seeds if s in ix]].mean(0))
        gain = late @ C - early @ C
        ok = always & (F[:, EARLY].mean(1) >= CAPTURE_MIN_EARLY_PM) & (F[:, sp].mean(1) >= CAPTURE_MIN_PM) \
            & (late @ C >= 0.3) & (early @ C < 0.2) & (gain >= CAPTURE_MIN_GAIN)
        scored.append(np.where(ok, gain, -9.0))
        centres.append(C)
    owner = np.argmax(np.stack(scored), axis=0)
    captured = []
    for t, (tid, title, seeds, (ya, yb)) in enumerate(TOPICS):
        gain, C = scored[t], centres[t]
        end = V[:, YEARS.index(yb)]   # neighbours as of the subject's last full-strength year
        items = []
        for i in np.argsort(-gain):
            if gain[i] < 0 or len(items) == CAPTURE_PER_TOPIC:
                break
            w = words[i]
            if owner[i] != t or w in seeds or w in CAPTURE_SKIP or any(related(w, s) for s in seeds) \
                    or any(related(w, it["w"]) for it in items):
                continue
            if tid != "casino" and w in SPAM:
                continue
            before, after = contrast(early[i], end[i], early[landmark], end[landmark], w)
            if not before or not after:
                continue
            # Year by year: closeness to the company the word kept in 2014-16
            # (the "from" words, at their 2014-16 positions) and to the subject.
            old = unit(early[[ix[x] for x in before]].mean(0))
            items.append({"w": w, "g": round(float(gain[i]), 2), "from": before, "to": after,
                          "old": r1(V[i] @ old), "new": r1(V[i] @ C),
                          "same": round(float(early[i] @ late3[i]), 2)})
        captured.append({"id": tid, "title": title, "seeds": seeds, "years": [ya, yb], "words": items})
        print(f"captured/{tid}: " + ", ".join(f"{it['w']}({it['g']})" for it in items))

    # --- tides ---
    tides = []
    for kind, label, fam in FAMILIES:
        fam = [w for w in fam if w in ix]
        s = F[[ix[w] for w in fam]].sum(0)
        tides.append({"kind": kind, "label": label, "words": fam, "pm": r1(s),
                      "peak": YEARS[int(s.argmax())]})
        print(f"tide/{label}: peak {YEARS[int(s.argmax())]}  {r1(s)}")

    # --- stayed ---
    stayed = []
    for w, sense in STAYED:
        if w not in ix or not always[ix[w]]:
            print(f"stayed/{w}: not in the site vocabulary for all years, dropped")
            continue
        i = ix[w]
        s = float(early[i] @ late3[i])
        print(f"stayed/{w}: {s:.2f}  {nearest(i, 0)} -> {nearest(i, ny - 1)}")
        if s < STAYED_MIN_SAME:
            continue
        stayed.append({"w": w, "sense": sense, "same": round(s, 2),
                       "then": nearest(i, 0), "now": nearest(i, ny - 1), "pm": r1(F[i])})

    # For scale: the same early-to-late similarity for every common word.
    typical = round(float(np.median(np.einsum("nd,nd->n", early[landmark], late3[landmark]))), 2)
    print(f"stayed: median over {len(landmark)} common words {typical}")

    out = {"years": YEARS, "machine": machine_out, "captured": captured,
           "tides": tides, "stayed": stayed,
           "stayedRef": {"median": typical, "n": int(len(landmark)), "minPm": LANDMARK_PM}}
    args.out.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {args.out} ({args.out.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
