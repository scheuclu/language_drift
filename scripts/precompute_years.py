"""Year pages ("yearbook") data: what each year did to English on the web.

    uv run python scripts/precompute_years.py [--data web/public/data/packed]

Reads the packed site data (vecs.bin, space_index.json, space_freq.bin) and
web/lib/feed.json, and writes web/lib/years.json (small, committed). Per year:

  moment   words whose frequency peaked that year, ranked by how far that year
           stands above the word's own average in the other eleven years
  rose     words that multiplied most from the year before
  fell     words that shrank most from the year before
  gone     words last in use that year (never back above 0.2 per million)
  arrived  the feed's arrivals for that year, with a source label
  sources  the named sources (below) behind the year's most particular words
  head     the year's headline: the three things that gained most on the year
           before, each either a source (its words added up) or one unlabelled word
  out      the same for what shrank most

About half of what moves in Common Crawl is the sample changing, not English:
spam waves, kinds of page entering or leaving the crawl, software-written
prose. SOURCES below names the ones we know, each by a few seed words. The seed
lists are hand-written. Which words get which label is computed: a word takes
the label of the source whose seeds it sits closest to in that year's
embedding, if it is close enough. A word with no label is not thereby "real
English": it only means no known source explains it.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from config import EMBEDDING_DIM, YEARS  # noqa: E402
from scripts.precompute_feed import find, related  # noqa: E402

YEARS = list(YEARS)
PRESENT_PM = 0.2        # below this a word was not in use (mirrors precompute_feed.py)
MOMENT_MIN_PM = 3.0     # per million in the year itself
MOMENT_MIN_X = 1.5      # year / mean of the other eleven years
MOMENT_N = 40           # the year's "most particular" words; the composition is counted over these
MOVE_MIN_PM = 5.0       # risers: per million in the year; fallers: in the year before
MOVE_MIN_X = 1.5
MOVE_N = 16
HEAD_MIN_X = 2.0        # headline items: at least doubled on the year before
HEAD_MIN_PM = 5.0       # ... and gained at least this many uses per million
SMOOTH = 0.3            # added to both sides of a ratio so near-zero counts do not explode
GONE_MIN_PEAK = 1.5     # a word that faded had to reach this in some year
GONE_MIN_YEARS = 3      # ... and be in use for at least this many
GONE_N = 16
HEAD_N = 3
SERIES_N = 4
SOURCE_N = 4
TAG_MIN_SIM = 0.5       # mean cosine to the two closest seeds of a source
STEP_MIN_PM = 32.0      # the "how far did common words move" index uses words this common

# (kind, label, seed words). kind: spam = pages made to sell or rank,
# crawl = a kind of page entering or leaving the sample, prose = software-written text.
SOURCES = [
    ("spam", "casino pages", "casino casinos slots roulette blackjack jackpot spins betting sportsbook poker pokies wagering"),
    ("spam", "dating and escort pages", "dating singles hookup personals matchmaking escorts escort"),
    ("spam", "porn pages", "porn nude xxx porno"),
    ("spam", "essay mills", "essay essays dissertation thesis"),
    ("spam", "pill pages", "viagra cialis pills erectile enlargement suppressant"),
    ("spam", "steroid pages", "steroids steroid anabolic bodybuilding"),
    ("spam", "CBD pages", "cbd hemp thc gummies kratom"),
    ("spam", "trading pages", "forex brokers traders"),
    ("spam", "replica-watch pages", "replica rolex watches"),
    ("spam", "darknet-market pages", "darknet tor"),
    ("spam", "rock-crusher catalogues", "crusher crushers crushing quarry"),
    ("spam", "bearing catalogues", "bearings bearing skf timken"),
    ("spam", "dumpster rental pages", "dumpster dumpsters"),
    ("spam", "wiring-diagram pages", "wiring diagram fuse"),
    ("spam", "marketing-funnel reviews", "clickfunnels funnels leadpages kajabi"),
    ("spam", "loan pages", "payday mortgage refinance fha"),
    ("spam", "furniture listings", "sofa loveseat upholstered cushions"),
    ("spam", "local-service pages", "roofing locksmith plumber hvac"),
    ("spam", "download pages", "apk keygen torrent freeware"),
    ("spam", "affiliate reviews", "bluehost grammarly canva vpn"),
    ("crawl", "patent texts", "embodiment embodiments wherein invention apparatus plurality"),
    ("crawl", "month-stamped listings", "jan feb mar apr jun jul aug sep oct nov dec"),
    ("crawl", "citation lists", "doi pp vol isbn scholar pubmed retrieved"),
    ("crawl", "sports reports", "inning innings bullpen rbis shortstop rebounds touchdowns"),
    ("crawl", "newswire datelines", "calif tenn fla ariz colo conn minn"),
    ("crawl", "blog and forum chatter", "lol haha tho yay hubby"),
    ("crawl", "forum software", "vbulletin quot placeholder pingback"),
    ("crawl", "court texts", "plaintiff petitioner appellant defendant"),
    ("crawl", "German pages", "und sie zu auf nicht"),
    ("crawl", "Chinese names", "xu feng zhang lin qiao"),
    ("prose", "language-model prose", "delve captivating fostering elevate unwavering ensuring enhances pivotal seamless realm intricate embark underscores meticulously"),
    ("prose", "rewritten articles", "likewise nonetheless utilize furthermore moreover additionally nevertheless"),
]
# Subject words that sit near a source's seeds without being part of it.
NEVER_TAG = {"ai", "generative", "chatgpt", "openai", "llms", "crypto", "nft", "nfts", "metaverse",
             "bitcoin", "cryptocurrency", "cryptocurrencies", "blockchain", "ethereum"}


def unit(x):
    return x / (np.linalg.norm(x, axis=-1, keepdims=True) + 1e-9)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=ROOT / "web" / "public" / "data" / "packed")
    ap.add_argument("--feed", type=Path, default=ROOT / "web" / "lib" / "feed.json")
    ap.add_argument("--out", type=Path, default=ROOT / "web" / "lib" / "years.json")
    args = ap.parse_args()

    ny = len(YEARS)
    words = json.load(open(find(args.data, "space_index.json")))["words"]
    n = len(words)
    ix = {w: i for i, w in enumerate(words)}
    V = unit(np.array(np.memmap(find(args.data, "vecs.bin"), dtype="<f4", mode="r",
                                shape=(n, ny, EMBEDDING_DIM))))
    F = np.fromfile(find(args.data, "space_freq.bin"), dtype="<f4").reshape(ny, n).T
    present = F >= PRESENT_PM
    r1 = lambda a: [round(float(x), 2 if x < 10 else 1) for x in a]  # noqa: E731
    r = lambda x: round(float(x), 1)  # noqa: E731

    sources = [(kind, label, [ix[w] for w in seeds.split() if w in ix]) for kind, label, seeds in SOURCES]
    seed_of = {i: g for g, (_, _, ids) in enumerate(sources) for i in ids}

    def tag(i: int, k: int) -> int:
        """Index of the source word i belongs to in year k, or -1."""
        if words[i] in NEVER_TAG:
            return -1
        if i in seed_of:
            return seed_of[i]
        if not present[i, k]:
            return -1
        best, bs = -1, TAG_MIN_SIM
        for g, (_, _, ids) in enumerate(sources):
            ids = [j for j in ids if present[j, k]]
            if len(ids) < 2:
                continue
            s = float(np.sort(V[ids, k] @ V[i, k])[-2:].mean())
            if s > bs:
                best, bs = g, s
        return best

    def dedupe(idx, limit):
        out = []
        for i in idx:
            if any(related(words[i], words[j]) for j in out):
                continue
            out.append(int(i))
            if len(out) == limit:
                break
        return out

    # How far common words moved between consecutive years (median cosine distance).
    step = 1 - np.einsum("nyd,nyd->ny", V[:, :-1], V[:, 1:])
    moved = [None] + [round(float(np.median(step[(F[:, k - 1] >= STEP_MIN_PM) & (F[:, k] >= STEP_MIN_PM), k - 1])), 3)
                      for k in range(1, ny)]

    peak = F.argmax(1)
    last = ny - 1 - present[:, ::-1].argmax(1)
    feed = {y["year"]: y for y in json.load(open(args.feed))["years"]}
    pages = []
    for k, year in enumerate(YEARS):
        other = (F.sum(1) - F[:, k]) / (ny - 1)
        x = (F[:, k] + SMOOTH) / (other + SMOOTH)
        ok = (peak == k) & (F[:, k] >= MOMENT_MIN_PM) & (x >= MOMENT_MIN_X)
        cand = np.where(ok)[0]
        mom = dedupe(cand[np.argsort(-x[cand])], MOMENT_N)
        mom_tag = [tag(i, k) for i in mom]
        moment = [{"w": words[i], "pm": r(F[i, k]), "x": r(x[i]), "g": g} for i, g in zip(mom, mom_tag)]

        rose, fell = [], []
        if k > 0:
            up = (F[:, k] + SMOOTH) / (F[:, k - 1] + SMOOTH)
            c = np.where((F[:, k] >= MOVE_MIN_PM) & (up >= MOVE_MIN_X))[0]
            for i in dedupe(c[np.argsort(-up[c])], MOVE_N):
                rose.append({"w": words[i], "a": r(F[i, k - 1]), "b": r(F[i, k]), "g": tag(i, k)})
            c = np.where((F[:, k - 1] >= MOVE_MIN_PM) & (1 / up >= MOVE_MIN_X))[0]
            for i in dedupe(c[np.argsort(up[c])], MOVE_N):
                fell.append({"w": words[i], "a": r(F[i, k - 1]), "b": r(F[i, k]), "g": tag(i, k - 1)})

        # Last seen: in use this year, never again. Needs later years to check against.
        gone = []
        if k < ny - 2:
            c = np.where((last == k) & (present.sum(1) >= GONE_MIN_YEARS) & (F.max(1) >= GONE_MIN_PEAK))[0]
            for i in dedupe(c[np.argsort(-F[c].max(1))], GONE_N):
                gone.append({"w": words[i], "pm": r(F[i].max()), "py": YEARS[int(peak[i])], "g": tag(i, int(peak[i]))})

        arrived = []
        for a in feed.get(year, {}).get("arrivals", []):
            i = ix[a["w"]]
            arrived.append({"w": a["w"], "to": a["to"], "pm": r(F[i, k]), "g": tag(i, min(k + 1, ny - 1))})

        # Sources behind the year's most particular words, largest first.
        count = {}
        for g in mom_tag:
            if g >= 0:
                count[g] = count.get(g, 0) + 1
        top = sorted(count, key=lambda g: -count[g])
        src = [{"g": g, "n": count[g], "pm": r1(F[sources[g][2]].sum(0))} for g in top[:SOURCE_N]]
        kinds = {"none": sum(g < 0 for g in mom_tag)}
        for g in mom_tag:
            if g >= 0:
                kinds[sources[g][0]] = kinds.get(sources[g][0], 0) + 1

        # Headline. Pool: words that at least doubled on the year before (2014
        # has no year before: words that peaked in it, against their own average).
        # A labelled word adds its gain to its source; an unlabelled word stands alone.
        prev = F[:, k - 1] if k > 0 else other
        ratio = (F[:, k] + SMOOTH) / (prev + SMOOTH)
        pool = np.where((F[:, k] >= MOVE_MIN_PM) & (ratio >= HEAD_MIN_X) & ((k > 0) | (peak == k)))[0]

        def rank(pool, mass, yk):
            src_mass, solo = {}, []
            for i in pool[np.argsort(-mass[pool])]:
                g = tag(int(i), yk)
                if g >= 0:
                    src_mass[g] = src_mass.get(g, 0.0) + float(mass[i])
                elif not any(related(words[i], words[j]) for j, _ in solo):
                    solo.append((int(i), float(mass[i])))
            items = [{"g": g, "pm": r(m)} for g, m in src_mass.items()] + [{"w": words[i], "pm": r(m)} for i, m in solo]
            solo = [(i, m) for i, m in solo if m >= HEAD_MIN_PM]
            return sorted((it for it in items if it["pm"] >= HEAD_MIN_PM), key=lambda it: -it["pm"]), solo

        ranked, solo = rank(pool, F[:, k] - prev, k)
        head = ranked[:HEAD_N]
        if solo and not any("w" in it for it in head):
            head = ranked[:HEAD_N - 1] + [{"w": words[solo[0][0]], "pm": r(solo[0][1])}]
        out_items = []
        if k > 0:
            lost = np.where((F[:, k - 1] >= MOVE_MIN_PM) & (1 / ratio >= HEAD_MIN_X))[0]
            out_items = rank(lost, F[:, k - 1] - F[:, k], k - 1)[0][:HEAD_N]

        # Four unlabelled words to chart: the biggest gainers, then words that
        # peaked this year, by how many uses per million above their own average.
        chart = [i for i, _ in solo]
        excess = F[:, k] - other
        for i in cand[np.argsort(-excess[cand])][:60]:
            if len(chart) >= 3 * SERIES_N:
                break
            if tag(int(i), k) < 0:
                chart.append(int(i))
        series = [{"w": words[i], "pm": r1(F[i])} for i in dedupe(chart, SERIES_N)]

        pages.append({"year": year, "head": head, "out": out_items, "series": series,
                      "kinds": kinds, "sources": src, "moment": moment, "rose": rose, "fell": fell,
                      "gone": gone, "arrived": arrived, "moved": moved[k]})

        lab = lambda it: f"{it['w']}" + (f"[{sources[it['g']][1]}]" if it["g"] >= 0 else "")  # noqa: E731
        hl = lambda it: f"{it.get('w') or '[' + sources[it['g']][1] + ']'} +{it['pm']}"  # noqa: E731
        print(f"== {year}  head: {', '.join(map(hl, head))}  out: {', '.join(map(hl, out_items))}  kinds: {kinds}  moved: {moved[k]}")
        print("   series:", ", ".join(x["w"] for x in series))
        print("   sources:", ", ".join(f"{sources[s['g']][1]} x{s['n']}" for s in src))
        print("   moment:", ", ".join(lab(it) for it in moment))
        print("   rose:", ", ".join(lab(it) for it in rose))
        print("   fell:", ", ".join(lab(it) for it in fell))
        print("   gone:", ", ".join(f"{lab(it)} {it['pm']}@{it['py']}" for it in gone))
        print("   arrived:", ", ".join(lab(it) for it in arrived))

    out = {"years": YEARS,
           "sources": [{"kind": kind, "label": label, "seeds": [words[i] for i in ids]} for kind, label, ids in sources],
           "limits": {"moment_n": MOMENT_N, "moment_pm": MOMENT_MIN_PM, "move_pm": MOVE_MIN_PM,
                      "step_pm": STEP_MIN_PM, "present_pm": PRESENT_PM},
           "pages": pages}
    args.out.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {args.out} ({args.out.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
