"""Data and evaluation for the /when page: which words date a pasted text.

    uv run python scripts/precompute_when.py --fetch --pages DIR   # once: sample pages
    uv run python scripts/precompute_when.py --pages DIR           # writes web/lib/when.json

The page fits a visitor's text against each year's word frequencies
(space_freq.bin, fetched by the browser). This script decides what that fit is
allowed to use and measures how good it is, on real pages whose crawl year is
known: `--fetch` streams 500 FineWeb pages per year (two snapshots, every 20th
row) into DIR. They are a test set and a calibration set, never shipped.

The fit, mirrored in web/lib/when.ts (keep the two in step):

    score[y] = sum over distinct known words of  log(pm[w,y] + ALPHA) - mean_y(...)
    p[y]     = softmax(score / T)

Each distinct word counts once, so a repeated topic word cannot stack. T is
fitted on half of the pages to minimise the log loss and reported on the other
half. Left out of the fit: the spam and crawl-composition families (topic, not
time, extended from hand-written seeds by nearness in meaning) and words that are capitalised mid-sentence in the sample (names date
the subject, not the writing).

web/lib/when.json (small, committed) holds the word lists, T and the measured
numbers the page quotes.
"""
import argparse
import collections
import json
import os
import re
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from config import EMBEDDING_DIM, YEARS  # noqa: E402
from pipeline.tokenizer import tokenize  # noqa: E402
from scripts.precompute_feed import CRAWL_FROM, CRAWL_TO, SPAM, find, related  # noqa: E402
from scripts.precompute_insights import (  # noqa: E402
    BASE_YEAR, FAMILIES, LANDMARK_PM, MACHINE_MIN_PM, MACHINE_MIN_RATIO,
    MACHINE_MIN_SAME, MACHINE_SKIP, unit,
)

YEARS = list(YEARS)
NY = len(YEARS)
ALPHA = 0.1                 # per million, added before the log
PAGES_PER_SNAPSHOT = 250
MIN_TOKENS = 30             # shorter pages are not scored
# An arrival: under ARRIVAL_ABSENT_PM in every year before its first, and it
# later reaches ARRIVAL_PEAK_PM. Strict on purpose; it is shown as a floor.
ARRIVAL_ABSENT_PM = 0.05
ARRIVAL_PEAK_PM = 1.0
# A name: seen at least NAME_MIN_SEEN times mid-sentence in the sample pages,
# capitalised in at least NAME_MIN_CAP of them.
NAME_MIN_SEEN = 4
NAME_MIN_CAP = 0.85
# The register comparison is quoted for texts at or above this level.
REGISTER_MIN_RATE = 10.0    # per 1,000 known words
REGISTER_MIN_DISTINCT = 3
TEMPERATURES = [5, 8, 10, 15, 20, 25, 30, 40, 50, 65, 80, 120, 200]
ERAS = [(2014, 2016), (2017, 2022), (2023, 2025)]


def fetch(pages: Path, year: int):
    """Stream one year's sample. Run in a child: the reader can hang at exit."""
    from datasets import load_dataset
    from pipeline.snapshot_registry import YEAR_TO_SNAPSHOTS
    snaps = YEAR_TO_SNAPSHOTS[year]
    rows = []
    for s in (snaps[len(snaps) // 4], snaps[(3 * len(snaps)) // 4]):
        ds = load_dataset("HuggingFaceFW/fineweb", name=s, streaming=True, split="train",
                          columns=["text", "language_score"])
        kept = 0
        for i, row in enumerate(ds):
            if i % 20 or row["language_score"] < 0.65:
                continue
            rows.append({"year": year, "snap": s, "text": row["text"][:20000]})
            kept += 1
            if kept >= PAGES_PER_SNAPSHOT:
                break
    (pages / f"fw_{year}.json").write_text(json.dumps(rows))
    print(year, len(rows), flush=True)
    os._exit(0)


# Kinds of page that entered or left the crawl. Seeds are extended to every
# word within FAMILY_MIN_COS of the seeds' centre (vectors averaged over the
# years), because a hand list of seven casino words misses the other hundred.
EXTRA_FAMILIES = [
    ("Sports betting", ["sportsbook", "betting", "poker", "wagering", "bettors"]),
    ("Sports reports", ["quarterback", "touchdown", "playoffs", "rebounds", "linebacker", "goalie"]),
    ("Adult pages", ["nude", "cam", "hookup", "escorts"]),
]
FAMILY_MIN_COS = 0.62


def load_vectors(data, n):
    return unit(np.array(np.memmap(find(data, "vecs.bin"), dtype="<f4", mode="r",
                                   shape=(n, NY, EMBEDDING_DIM))))


def topic_families(words, ix, V):
    M = unit(V.mean(1))
    seeds = [(label, fam) for kind, label, fam in FAMILIES if kind in ("rose", "left")] + EXTRA_FAMILIES
    out, taken = [], set()
    for label, fam in seeds:
        fam = [w for w in fam if w in ix]
        s = M @ unit(M[[ix[w] for w in fam]].mean(0))
        near = [words[i] for i in np.argsort(-s) if s[i] >= FAMILY_MIN_COS]
        ws = [w for w in dict.fromkeys(fam + near) if w not in taken]
        taken.update(ws)
        out.append({"label": label, "words": ws})
    for label, ws in (("Spam pages", SPAM), ("Listing boilerplate", CRAWL_FROM), ("Cookie notices", CRAWL_TO)):
        ws = sorted(w for w in ws if w in ix and w not in taken)
        taken.update(ws)
        out.append({"label": label, "words": ws})
    return out


def machine_words(words, F, V):
    """The post-2022 register, by the rule in precompute_insights.py, in full."""
    always = (F >= 0.2).all(1)
    landmark = np.where(always & (F.mean(1) >= LANDMARK_PM))[0]
    b, e = YEARS.index(BASE_YEAR), NY - 1
    ratio = (F[:, e] + 0.05) / (F[:, b] + 0.05)
    same = np.einsum("nd,nd->n", V[:, b], V[:, e])
    cand = np.where(always & (F[:, e] >= MACHINE_MIN_PM) & (ratio >= MACHINE_MIN_RATIO)
                    & (same >= MACHINE_MIN_SAME))[0]
    out = []
    for i in cand[np.argsort(-ratio[cand])]:
        w = words[i]
        near = []
        for j in np.argsort(-(V[landmark, e] @ V[i, e])):
            x = words[landmark[j]]
            if related(x, w) or any(related(x, o) for o in near):
                continue
            near.append(x)
            if len(near) == 6:
                break
        if w in MACHINE_SKIP or w in SPAM or any(x in SPAM for x in near):
            continue
        if any(related(w, m) for m in out):
            continue
        out.append(w)
    return out


_WORD = re.compile(r"[A-Za-z][A-Za-z'\-]*")


def name_words(texts, ix):
    cap, tot = collections.Counter(), collections.Counter()
    for text in texts:
        for line in text.split("\n"):
            toks = line.split()
            if len(toks) < 8 or sum(t[:1].isupper() for t in toks) > 0.5 * len(toks):
                continue   # headings and title-case lines say nothing
            for a, b in zip(toks, toks[1:]):
                if a[-1:] in '.!?:"”)':
                    continue
                m = _WORD.fullmatch(b.strip(".,;:!?()\"“”'’"))
                if not m or m.group(0).lower() not in ix:
                    continue
                w = m.group(0).lower()
                tot[w] += 1
                cap[w] += b[:1].isupper()
    return sorted(w for w in tot if tot[w] >= NAME_MIN_SEEN and cap[w] / tot[w] >= NAME_MIN_CAP)


def era(yi):
    y = YEARS[yi]
    return next(k for k, (a, b) in enumerate(ERAS) if a <= y <= b)


def auc(pos, neg):
    v = np.concatenate([pos, neg])
    r = v.argsort().argsort() + 1
    return float((r[: len(pos)].sum() - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=ROOT / "web" / "public" / "data" / "packed")
    ap.add_argument("--pages", type=Path, required=True, help="directory of sample pages")
    ap.add_argument("--fetch", action="store_true", help="download the sample pages and stop")
    ap.add_argument("--fetch-year", type=int, help=argparse.SUPPRESS)
    ap.add_argument("--out", type=Path, default=ROOT / "web" / "lib" / "when.json")
    args = ap.parse_args()

    if args.fetch_year:
        fetch(args.pages, args.fetch_year)
    if args.fetch:
        import subprocess
        args.pages.mkdir(parents=True, exist_ok=True)
        procs = [subprocess.Popen([sys.executable, __file__, "--pages", str(args.pages),
                                   "--fetch-year", str(y)]) for y in YEARS]
        sys.exit(max(p.wait() for p in procs))

    words = json.load(open(find(args.data, "space_index.json")))["words"]
    n = len(words)
    ix = {w: i for i, w in enumerate(words)}
    F = np.fromfile(find(args.data, "space_freq.bin"), dtype="<f4").reshape(NY, n).T.astype(np.float64)
    r3 = lambda x: round(float(x), 3)  # noqa: E731

    # --- word lists ---
    V = load_vectors(args.data, n)
    machine = machine_words(words, F.astype(np.float32), V)
    families = topic_families(words, ix, V)
    del V
    family_words = {w for f in families for w in f["words"]} - set(machine)
    for f in families:
        f["words"] = [w for w in f["words"] if w in family_words]
        print(f"  family {f['label']}: {len(f['words'])}")
    first = np.argmax(F >= ARRIVAL_ABSENT_PM, axis=1)
    arrival = {words[i]: YEARS[first[i]] for i in np.where((first > 0) & (F.max(1) >= ARRIVAL_PEAK_PM))[0]}

    raw = [r for y in YEARS for r in json.load(open(args.pages / f"fw_{y}.json"))]
    names = name_words((r["text"] for r in raw), ix)
    names = [w for w in names if w not in arrival and w not in family_words]
    print(f"machine {len(machine)}, arrivals {len(arrival)}, family words {len(family_words)}, names {len(names)}")

    skip = np.zeros(n, bool)
    skip[[ix[w] for w in family_words | set(names)]] = True
    mach = np.zeros(n, bool)
    mach[[ix[w] for w in machine]] = True
    L = np.log(F + ALPHA)
    R = L - L.mean(1, keepdims=True)
    R[skip] = 0.0

    # --- pages ---
    pages = []          # (year index, token ids)
    for r in raw:
        t = np.array([ix[w] for w in tokenize(r["text"]) if w in ix], dtype=np.int64)
        if len(t) >= MIN_TOKENS:
            pages.append((YEARS.index(r["year"]), t))
    S = np.stack([R[np.unique(t)].sum(0) for _, t in pages])
    y = np.array([p[0] for p in pages])
    tune, test = np.arange(0, len(pages), 2), np.arange(1, len(pages), 2)

    def post(T, idx):
        z = S[idx] / T
        q = np.exp(z - z.max(1, keepdims=True))
        return q / q.sum(1, keepdims=True)

    def loss(T, idx):
        return float(-np.log(post(T, idx)[np.arange(len(idx)), y[idx]]).mean())

    T = TEMPERATURES[int(np.argmin([loss(t, tune) for t in TEMPERATURES]))]
    q = post(T, test)
    pred, yt = q.argmax(1), y[test]
    d = np.abs(pred - yt)
    conf = q.max(1)
    top = np.argsort(-conf)[: len(test) // 10]
    mid = NY // 2
    era_hit = np.mean([era(a) == era(b) for a, b in zip(pred, yt)])
    era_mid = np.mean([era(mid) == era(b) for b in yt])
    reliability = []
    for lo, hi in [(0, 0.12), (0.12, 0.16), (0.16, 0.22), (0.22, 1.01)]:
        m = (conf >= lo) & (conf < hi)
        if m.sum():
            reliability.append({"said": r3(conf[m].mean()), "right": r3((d[m] == 0).mean()), "n": int(m.sum())})
    # late against early: the direction of the lean, as a ranking
    lean = S[:, -3:].mean(1) - S[:, :3].mean(1)
    yy = np.array(YEARS)[y]
    ev = {
        "pages": len(pages), "test": len(test), "T": T,
        "exact": r3((d == 0).mean()), "within1": r3((d <= 1).mean()), "mae": r3(d.mean()),
        "chanceExact": r3(1 / NY),
        "chanceWithin1": r3(np.mean([(np.abs(np.arange(NY) - b) <= 1).mean() for b in yt])),
        "maeMiddle": r3(np.abs(mid - yt).mean()),
        "era": r3(era_hit), "eraMiddle": r3(era_mid),
        "logLoss": r3(loss(T, test)), "logLossUniform": r3(np.log(NY)),
        "effectiveYears": r3(np.exp(loss(T, test))),
        "top10Exact": r3((d[top] == 0).mean()), "top10Within1": r3((d[top] <= 1).mean()),
        "reliability": reliability,
        "aucLate": r3(auc(lean[yy >= 2024], lean[yy <= 2022])),
        "aucEarly": r3(auc(-lean[yy <= 2016], -lean[yy >= 2018])),
    }
    print("real pages:", json.dumps(ev))

    # --- the ceiling: bags of words drawn from a year's own distribution ---
    rng = np.random.default_rng(0)
    P = F / F.sum(0)
    Lall = L - np.log((F + ALPHA).sum(0))   # the full multinomial fit
    bags = []
    for size in (150, 500, 2000):
        hit = near = 0
        for yi in range(NY):
            C = rng.multinomial(size, P[:, yi], size=200)
            p = (C @ Lall).argmax(1)   # full counts, nothing left out: the best case
            hit += (p == yi).sum()
            near += (np.abs(p - yi) <= 1).sum()
        bags.append({"words": size, "exact": r3(hit / (200 * NY)), "within1": r3(near / (200 * NY))})
    print("bags:", bags)

    # --- the register, page by page ---
    web_rate = (F[mach].sum(0) / F.sum(0) * 1000)
    groups = [("2014–2019", 2014, 2019), ("2020–2022", 2020, 2022), ("2023", 2023, 2023), ("2024–2025", 2024, 2025)]
    rate = np.array([mach[t].mean() * 1000 if len(t) >= 100 else np.nan for _, t in pages])
    distinct = np.array([mach[np.unique(t)].sum() for _, t in pages])
    marked = (rate >= REGISTER_MIN_RATE) & (distinct >= REGISTER_MIN_DISTINCT)
    reg_pages = []
    for label, a, b in groups:
        m = (yy >= a) & (yy <= b) & ~np.isnan(rate)
        reg_pages.append({"label": label, "n": int(m.sum()), "share": r3(marked[m].mean()),
                          "none": r3((distinct[m] == 0).mean())})
    print("register pages:", reg_pages)

    # --- arrivals as a floor: how often is a page older than a word in it? ---
    arr_first = np.full(n, -1)
    for w, yr in arrival.items():
        if w not in family_words:
            arr_first[ix[w]] = YEARS.index(yr)
    has = wrong = 0
    for yi, t in pages:
        f = arr_first[t].max()
        has += f >= 0
        wrong += f > yi
    ev["arrivalPages"] = int(has)
    ev["arrivalShare"] = r3(has / len(pages))
    ev["arrivalWrong"] = int(wrong)
    print(f"arrivals: {has} pages carry one ({has / len(pages):.1%}), {wrong} of them older than the word")

    out = {
        "years": YEARS, "alpha": ALPHA, "T": T, "minWords": MIN_TOKENS,
        "machine": machine, "arrival": arrival, "families": families, "names": names,
        "register": {"web": [round(float(x), 2) for x in web_rate], "minRate": REGISTER_MIN_RATE,
                     "minDistinct": REGISTER_MIN_DISTINCT, "pages": reg_pages},
        "eval": ev, "bags": bags,
    }
    args.out.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    print(f"wrote {args.out} ({args.out.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
