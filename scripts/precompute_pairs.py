"""Pairs gallery data: how the relationship between two words changed.

    uv run python scripts/precompute_pairs.py [--data web/public/data/packed]

Reads the packed site data (vecs.bin, space_index.json, space_freq.bin) and
writes web/lib/pairs.json (small, committed). Three kinds of pair:

  switched  a word that left one partner for another (zoom: lens -> meetings)
  together  two words that ended up close after starting apart
  handover  two words in the same place, one fading while the other rose

Every similarity is the cosine between the two words' vectors in one year, and
"from -> to" is the mean of the first three and of the last three years in
which both words were in use (>= 0.2 per million).

What is computed and what is hand-written:
  * The candidate lists, their order and every number are computed.
  * Common Crawl changed what kinds of page it holds, and that moves far more
    pairs than the world does. GENRES below are hand-written seed words for
    those kinds of page; a word that moved towards or away from one, or sits
    inside one, is left out of the search (the thresholds are below).
  * What survives is ranked and read by hand. SKIP_* lists what was read and
    removed: pairs whose neighbours showed a cause the genre filter missed
    (regional crawl shifts, shop and course pages), fixed phrases, and
    repeats of a story already shown. The sizes of those lists are written to
    the output so the page can say how many.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from config import EMBEDDING_DIM, YEARS  # noqa: E402
from scripts.precompute_feed import CRAWL_FROM, PROSE, SPAM, find, related  # noqa: E402

YEARS = list(YEARS)
NY = len(YEARS)
PRESENT_PM = 0.2
FLIP_SCORE = 0.07           # changepoint score at which the site calls a word a flip
ARRIVAL_SPAM_LEVEL = 0.45   # a late arrival this close to spam or machine prose is left out
HANDOVER_SIM = 0.5
HANDOVER_FALL = 0.7         # the fading word kept at most this share of its frequency
HANDOVER_MOVE = 0.2
SPAN = 3                    # years averaged at each end
MIN_MEAN_PM = 3.0           # established word: mean per million, in use every year
MIN_ANY_PM = 1.0            # ... and never below this
ARRIVAL_MIN_PM = 3.0        # late arrival: per million over its last three years
PARTNER_PM = 8.0            # the fixed partner of a "switched" word is this common
NOISE_EDGES = [1, 2, 4, 8, 16, 32, 64, 128, 1e12]
PER_KIND = 16
PER_HANDOVER = 14

# --- kinds of page whose share of the crawl changed (hand-written seeds) -----
# name: (seed words, kind, level at which a word counts as inside it)
# A word is excluded if its similarity to a genre moved by GENRE_MOVE in the
# genre's direction ("rose": towards it by 2023-25, "left": away from where it
# was in 2014-16), or if it sits at or above the level (None: movement only).
# "sits" genres are judged by level alone, because ordinary words drift towards
# them for real reasons (zoom and remote moved towards wellbeing copy in 2020).
GENRE_MOVE = 0.15
GENRES = {
    "spam": (SPAM, "rose", 0.30),
    "machine prose": (PROSE, "rose", 0.45),
    "patents and citations": (CRAWL_FROM, "left", None),
    "sports reports": ({"inning", "innings", "rbi", "shortstop", "bullpen", "baseman", "pitcher",
                        "touchdown", "quarterback", "rebounds", "playoffs", "scored"}, "left", None),
    "newswire": ({"said", "spokesman", "told", "reporters", "according", "officials", "statement",
                  "declined", "spokeswoman", "tuesday"}, "left", None),
    "2012 politics": ({"romney", "boehner", "obamacare", "gop", "senate", "republicans", "democrats",
                       "congress"}, "left", None),
    "forums": ({"lol", "haha", "thread", "im", "dont", "yeah", "thx", "btw", "imo"}, "left", None),
    "local services": ({"plumber", "movers", "dentist", "lawyers", "roofing", "technicians", "hvac",
                        "contractors", "locksmith", "plumbing"}, "rose", 0.33),
    "shop boilerplate": ({"shipping", "dispatched", "refund", "courier", "parcel", "postage",
                          "checkout", "returns"}, "rose", 0.40),
    "legal boilerplate": ({"consent", "cookies", "parties", "obliged", "hereby", "agree", "terms",
                           "liability"}, "rose", 0.40),
    "marketing copy": ({"leads", "conversion", "audience", "roi", "crm", "funnel", "seo", "landing",
                        "engagement", "campaigns"}, "rose", 0.40),
    "injury lawyers": ({"accident", "compensation", "injury", "negligence", "attorneys", "lawyer",
                        "claim", "injured"}, "rose", 0.40),
    "care and cleaning copy": ({"dental", "smile", "teeth", "skin", "scalp", "serum", "hydration",
                                "moisture", "residue", "surfaces", "dirt", "debris"}, "rose", 0.40),
    "translated web novels": ({"wang", "wu", "chen", "zhang", "suddenly", "shouted", "immediately",
                               "li", "liu"}, "rose", None),
    "cracked software": ({"crack", "keygen", "torrent", "serial", "activation", "download",
                          "cracked"}, "rose", None),
    "travel copy": ({"serene", "scenic", "getaway", "picturesque", "breathtaking", "nestled",
                     "quaint", "stroll", "greenery"}, "sits", 0.40),
    "decor copy": ({"decor", "cozy", "stylish", "farmhouse", "minimalist", "chic", "elegant",
                    "palette", "accessory"}, "sits", 0.40),
    "wellbeing copy": ({"gratitude", "mindset", "positivity", "resilience", "wellbeing",
                        "mindfulness", "empowerment", "selves"}, "sits", 0.40),
}

# --- read by hand and removed -------------------------------------------------
# Each was in the computed list; its neighbours showed the pair moved because a
# kind of page arrived or left, or the pair is a fixed phrase and not a story.
SKIP_SWITCHED = {"lockdown", "listing", "commenting", "means", "aud", "remote", "subscription",
                 "honours", "honour", "crushing", "seniors", "complimentary", "surprises", "ore", "dash", "redirected",
                 "slideshow", "ji"}
SKIP_TOGETHER = {frozenset(p.split("~")) for p in """
    kratom~mushroom darknet~onion mattress~nectar dial~sapphire kubernetes~admin fintech~tech
    governor~lagos subscription~tiers liquidity~centralized azure~endpoint restart~persists
    toys~stimulation binance~assets outbreak~reopen follow~instructions maths~syllabus pairs~swap
    ng~nh aws~dataset perimeter~intrusion prof~secretariat exam~mock advancing~pioneering
    responders~frontline crusher~crushing happens~occurs click~whatsapp interviews~qualitative
    diploma~msc sourced~recyclable borrow~collateral enquiry~emailing bachelor~honours
    textile~sustainably measures~vigilant proceed~redirected chain~procurement resume~cv
    main~primary credentials~verifying personalised~individualized regulatory~frameworks
    graduates~programmes cyber~authentication leo~zodiac fuller~fullness protection~shield
    canva~editing chatbot~responses iot~autonomous
""".split()}
SKIP_HANDOVER = set("""
    iran iranian syrian soviet influenza flu sql tasted algebra subsidies starring dividend bacon
    encoding abuses unemployed tehran pew ieee tcp flaw barack hiv hepatitis tart germans sequel toasted militants malt premiere ale afghan
""".split())   # by fading word


def unit(x):
    return x / (np.linalg.norm(x, axis=-1, keepdims=True) + 1e-9)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=ROOT / "web" / "public" / "data" / "packed")
    ap.add_argument("--out", type=Path, default=ROOT / "web" / "lib" / "pairs.json")
    ap.add_argument("--why", nargs="*", default=[], help="print each of these words' similarity to every genre")
    ap.add_argument("--show", type=int, default=0, help="print this many candidates per kind and write nothing")
    args = ap.parse_args()

    words = json.load(open(find(args.data, "space_index.json")))["words"]
    n = len(words)
    ix = {w: i for i, w in enumerate(words)}
    V = np.array(np.memmap(find(args.data, "vecs.bin"), dtype="<f4", mode="r",
                           shape=(n, NY, EMBEDDING_DIM)))
    V = unit(V)
    F = np.fromfile(find(args.data, "space_freq.bin"), dtype="<f4").reshape(NY, n).T
    present = F >= PRESENT_PM
    always = present.all(1)

    # --- the words searched: in use every year and reasonably common ---------
    U = np.where(always & (F.mean(1) >= MIN_MEAN_PM) & (F.min(1) >= MIN_ANY_PM))[0]
    uw = [words[i] for i in U]
    nu = len(U)
    VU = V[U]
    fe, fl = F[U, :SPAN].mean(1), F[U, -SPAN:].mean(1)
    ratio = (fl + 0.1) / (fe + 0.1)

    # mean of per-year cosines at each end, so the numbers match the chart
    dE = np.zeros((nu, nu), dtype=np.float32)
    dL = np.zeros((nu, nu), dtype=np.float32)
    for y in range(SPAN):
        dE += VU[:, y] @ VU[:, y].T
        dL += VU[:, NY - 1 - y] @ VU[:, NY - 1 - y].T
    dE /= SPAN
    dL /= SPAN
    np.fill_diagonal(dE, 0)
    np.fill_diagonal(dL, 0)

    # --- genre filter ---------------------------------------------------------
    E, L = unit(VU[:, :SPAN].mean(1)), unit(VU[:, -SPAN:].mean(1))
    early_all, late_all = unit(V[:, :SPAN].mean(1)), unit(V[:, -SPAN:].mean(1))
    bad = np.zeros(nu, bool)
    genre_n = {}
    arrivals = np.where(~always & present[:, -SPAN:].all(1) & (F[:, -SPAN:].mean(1) >= ARRIVAL_MIN_PM))[0]
    arr_bad = np.array([words[i] in SPAM or words[i] in PROSE for i in arrivals])
    for name, (seeds, kind, level) in GENRES.items():
        rows = [ix[s] for s in seeds if s in ix]
        if kind != "left":
            c = unit(late_all[rows].mean(0))
            lvl, mv = L @ c, L @ c - E @ c
            if seeds is SPAM or seeds is PROSE:
                arr_bad |= late_all[arrivals] @ c >= ARRIVAL_SPAM_LEVEL
        else:
            c = unit(early_all[rows].mean(0))
            lvl, mv = E @ c, E @ c - L @ c
        m = np.array([w in seeds for w in uw])
        if kind != "sits":
            m |= mv >= GENRE_MOVE
        if level is not None:
            m |= lvl >= level
        genre_n[name] = int(m.sum())
        for w in args.why:
            if w in uw:
                j = uw.index(w)
                print(f"  {w:12s} {name:24s} level {lvl[j]:.2f} moved {mv[j]:+.2f} {'EXCLUDED' if m[j] else ''}")
            elif w in ix and kind != "left":
                print(f"  {w:12s} {name:24s} level {float(late_all[ix[w]] @ c):.2f} (arrival)")
        bad |= m
    print(f"universe {nu} words; {int(bad.sum())} excluded by genre: {genre_n}")
    print(f"late arrivals {len(arrivals)}; {int(arr_bad.sum())} excluded by genre")
    arrivals = [int(i) for i in arrivals[~arr_bad]]

    # --- changepoint score, as in precompute_feed.py ---------------------------
    S = np.einsum("nyd,nzd->nyz", VU, VU)
    flip = np.full(nu, -1.0)
    for k in range(2, NY - 1):
        m = NY - k
        wa = (S[:, :k, :k].sum((1, 2)) - k) / (k * (k - 1))
        wb = (S[:, k:, k:].sum((1, 2)) - m) / (m * (m - 1))
        flip = np.maximum(flip, np.minimum(wa, wb) - S[:, :k, k:].mean((1, 2)))
    del S

    # --- how much does a pair's similarity wobble from year to year? ----------
    # Measured on every searched word and its 10 nearest in 2025, by the
    # frequency of the rarer word: median and 90th centile of |change| between
    # consecutive years.
    S_last = VU[:, -1] @ VU[:, -1].T
    np.fill_diagonal(S_last, -1)
    nb = np.argpartition(-S_last, 10, axis=1)[:, :10]
    del S_last
    rows_ = np.repeat(np.arange(nu), 10)
    cols_ = nb.ravel()
    ser = np.einsum("nyd,nyd->ny", VU[rows_], VU[cols_])
    step = np.abs(np.diff(ser, axis=1))
    gm = np.exp(np.log(F[U] + 1e-6).mean(1))
    pm_min = np.minimum(gm[rows_], gm[cols_])
    noise = []
    for a, b in zip(NOISE_EDGES, NOISE_EDGES[1:]):
        m = (pm_min >= a) & (pm_min < b)
        if m.sum() > 50:
            noise.append({"pm": a, "median": round(float(np.median(step[m])), 3),
                          "p90": round(float(np.percentile(step[m], 90)), 3)})
    print("pair noise:", noise)

    def wobble(pm):
        v = noise[0]["p90"]
        for r in noise:
            if pm >= r["pm"]:
                v = r["p90"]
        return v

    wob = np.array([wobble(g) for g in gm])
    pair_wob = np.maximum(wob[:, None], wob[None, :])

    d = dL - dE
    mu, sd = d.mean(1), d.std(1)
    ok = ~bad
    okp = ok[:, None] & ok[None, :]

    def spec(a, b):
        """How unusual this change is for both words (z-score, the smaller)."""
        return min((d[a, b] - mu[a]) / sd[a], (d[a, b] - mu[b]) / sd[b])

    def series(i, j):
        """Per-year cosine of two global word rows; None where either was not in use."""
        s = np.einsum("yd,yd->y", V[i], V[j])
        both = present[i] & present[j]
        return [round(float(x), 2) if k else None for x, k in zip(s, both)]

    def ends(s):
        v = [x for x in s if x is not None]
        k = min(SPAN, len(v) // 2)
        return float(np.mean(v[:k])), float(np.mean(v[-k:])), k

    r1 = lambda a: [round(float(x), 1) for x in a]  # noqa: E731

    # --- switched: a word that left one partner for another -------------------
    partner = ok & (F[U].mean(1) >= PARTNER_PM)
    cand = []
    for a in np.where(ok & (flip >= FLIP_SCORE))[0]:
        thr = 2.5 * pair_wob[a]
        gain = np.where(partner & (d[a] >= np.maximum(0.2, thr)) & (dL[a] >= 0.4), d[a], -9)
        loss = np.where(partner & (-d[a] >= np.maximum(0.2, thr)) & (dE[a] >= 0.4), -d[a], -9)
        for arr in (gain, loss):
            for j in np.argsort(-arr)[:40]:
                if arr[j] > -9 and related(uw[a], uw[j]):
                    arr[j] = -9
        b, c = int(loss.argmax()), int(gain.argmax())
        if loss[b] <= -9 or gain[c] <= -9 or dE[a, b] <= dE[a, c] or dL[a, c] <= dL[a, b]:
            continue
        score = min(-d[a, b], d[a, c]) / pair_wob[a, [b, c]].max()
        cand.append((score, a, b, c))
    cand.sort(reverse=True)
    switched, used, skipped_sw = [], set(), 0
    for score, a, b, c in cand:
        if a in used or b in used or c in used:
            continue
        if uw[a] in SKIP_SWITCHED:
            skipped_sw += 1
            continue
        used |= {a, b, c}
        sb, sc = series(U[a], U[b]), series(U[a], U[c])
        cross = next((YEARS[y] for y in range(NY) if sc[y] > sb[y]), None)
        switched.append({"w": uw[a], "from": uw[b], "to": uw[c], "sf": sb, "st": sc, "year": cross,
                         "pm": r1(F[U[a]])})
        if len(switched) >= (args.show or PER_KIND):
            break
    print(f"\nswitched ({len(cand)} candidates, {skipped_sw} skipped by hand)")
    for x in switched:
        print(f"  {x['w']}: {x['from']} {x['sf'][0]}>{x['sf'][-1]}  ->  {x['to']} {x['st'][0]}>{x['st'][-1]}  ({x['year']})")

    # --- together: two words that ended up close -------------------------------
    shown = {x["w"] for x in switched}   # their story is already told above
    mask = np.triu(okp & (d >= 0.2) & (dL >= 0.45) & (d >= 2.5 * pair_wob), 1)
    idx = np.argwhere(mask)
    rows = []
    for a, b in idx:
        if related(uw[a], uw[b]):
            continue
        rows.append((spec(a, b), int(U[a]), int(U[b])))
    n_est = len(rows)
    # late arrivals: compare over the years both words were in use
    pool = np.concatenate([U[ok], np.array(arrivals, dtype=int)])
    for i in arrivals:
        first = int(np.argmax(present[i]))
        if not present[i, first:].all() or NY - first < 3:
            continue
        k = min(SPAN, (NY - first) // 2)
        s = np.einsum("nyd,yd->ny", V[pool][:, first:], V[i, first:])
        both = present[pool][:, first:]
        a0 = s[:, :k].mean(1)
        a1 = s[:, -k:].mean(1)
        dd = a1 - a0
        z = (dd - dd.mean()) / dd.std()
        thr = 2.5 * np.sqrt(SPAN / k) * wobble(float(F[i, -SPAN:].mean()))
        for j in np.where(both.all(1) & (dd >= max(0.2, thr)) & (a1 >= 0.45))[0]:
            if pool[j] == i or related(words[i], words[pool[j]]):
                continue
            rows.append((float(z[j]), int(i), int(pool[j])))
    rows.sort(reverse=True)
    together, count, seen, skipped_tg = [], {}, set(), 0
    for z, i, j in rows:
        key = frozenset((words[i], words[j]))
        if key in seen or count.get(i, 0) >= 1 or count.get(j, 0) >= 1:
            continue
        seen.add(key)
        # one pair per word, and a word's best pair is its only chance: if that
        # pair is skipped or already told, its weaker pairs are not promoted
        count[i] = count.get(i, 0) + 1
        count[j] = count.get(j, 0) + 1
        if key in SKIP_TOGETHER:
            skipped_tg += 1
            continue
        if key & shown:
            continue
        s = series(i, j)
        a0, a1, _ = ends(s)
        together.append({"a": words[i], "b": words[j], "s": s, "from": round(a0, 2), "to": round(a1, 2)})
        if len(together) >= (args.show or PER_KIND):
            break
    print(f"\ntogether ({n_est} established pairs + arrivals = {len(rows)}, {skipped_tg} skipped by hand)")
    for x in together:
        print(f"  {x['a']}~{x['b']} {x['from']}>{x['to']}")

    # --- handover: same place, one fading while the other rose ----------------
    # b sits now where a sat in 2014-16 (cosine of b's 2023-25 position with
    # a's 2014-16 position >= HANDOVER_SIM), a lost at least 30% of its
    # frequency and b is now the more common. Then either b at least doubled
    # (or arrived) from below a, or b was somewhere else in 2014-16 and moved in.
    Lp, Ep = late_all, early_all
    fall = [int(U[a]) for a in np.where(ok & (ratio <= HANDOVER_FALL))[0]]
    rise = [int(U[a]) for a in np.where(ok)[0]] + [i for i in arrivals if present[i, -5:].all()]
    T = Lp[rise] @ Ep[fall].T
    rows = []
    for r, c in np.argwhere(T >= HANDOVER_SIM):
        i, j = fall[c], rise[r]
        if F[j, -SPAN:].mean() <= F[i, -SPAN:].mean() or related(words[i], words[j]):
            continue
        grew = F[j, -SPAN:].mean() >= 2 * F[j, :SPAN].mean() and F[j, :SPAN].mean() < F[i, :SPAN].mean()
        moved_in = bool(always[j]) and F[j, -SPAN:].mean() > F[j, :SPAN].mean() and T[r, c] - float(Ep[j] @ Ep[i]) >= HANDOVER_MOVE
        if not (grew or moved_in):
            continue
        rows.append((float(T[r, c]), i, j))
    rows.sort(reverse=True)
    handover, used, skipped_ho = [], set(), 0
    for t, i, j in rows:   # best first: each fading word gets its closest successor only
        if i in used:
            continue
        used.add(i)
        if j in used:
            continue
        if words[i] in SKIP_HANDOVER:
            skipped_ho += 1
            continue
        used.add(j)
        handover.append({"a": words[i], "b": words[j], "t": round(t, 2), "s": series(i, j),
                         "pa": r1(F[i]), "pb": r1(F[j])})
        if len(handover) >= (args.show or PER_HANDOVER):
            break
    print(f"\nhandover ({len(rows)} candidates, {skipped_ho} skipped by hand)")
    for x in handover:
        print(f"  {x['a']} -> {x['b']}  T{x['t']}  {x['pa'][0]}>{x['pa'][-1]} / {x['pb'][0]}>{x['pb'][-1]}")

    if args.show:
        return
    out = {
        "years": YEARS, "noise": noise,
        "stats": {"searched": nu, "excluded": int(bad.sum()), "genres": list(GENRES),
                  "arrivals": len(arrivals),
                  "skipped": {"switched": len(SKIP_SWITCHED), "together": len(SKIP_TOGETHER),
                              "handover": len(SKIP_HANDOVER)}},
        "switched": switched, "together": together, "handover": handover,
    }
    args.out.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {args.out} ({args.out.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
