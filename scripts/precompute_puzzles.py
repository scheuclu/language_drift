"""Precompute the puzzle pool for the daily game at /play.

A puzzle is one word that changed company (or arrived) between 2014 and 2025.
The player sees the company it keeps now, the company it kept then, the year
of the turn and finally its first letter and length, and guesses after each.

The pool is hand-picked: `PUZZLES` below maps each word to a topic and a
one-line explanation written by hand. Everything else (the neighbours, the
year) is computed from the packed web data, with the same changepoint score
and neighbour contrast as `precompute_feed.py`. A word only becomes a puzzle
if it is listed here AND still passes the checks after a retrain, so the
script prints what it dropped and why. Words that score well but were removed
by hand are listed in `REMOVED` with the reason, so nobody adds them back.

Writes one small JSON that is committed with the site:

    web/lib/puzzles.json

Usage:
    uv run python scripts/precompute_puzzles.py [--data web/public/data/packed]
"""
import argparse
import json
import random
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config import EMBEDDING_DIM, YEARS  # noqa: E402
from scripts.precompute_feed import (  # noqa: E402
    LANDMARK_FREQ_PM, MIN_SIDE, PRESENT_PM, find, related, tag,
)

ROOT = Path(__file__).resolve().parent.parent
CLUE_WORDS = 4         # neighbours shown per clue
EDGE_YEARS = 3         # "then" = first three years before the turn, "now" = last three
MIN_SCORE = 0.03       # changepoint score a hand-picked flip must still reach
GUESS_LIST = 6000      # most frequent words offered by the guess box
SEED = 42

# Never shown as a clue: explicit words, and tokens that are not words to a
# reader (months, contraction stems, other languages, patent boilerplate).
CLUE_BLOCK = set("""
sexy porn nude erectile dysfunction pills enhancement penis lesbian gay hookup rape
tho usa mon lol pic pics isn don didn aren doesn weren wouldn hasn wasn couldn
und der von que del des les est con sub non pre etc www com org lastname firstname
jan feb mar apr jun jul aug sep sept oct nov dec
embodiment embodiments comprising comprises wherein thereof therein herein
calif reads likewise nonetheless utilizing
""".split())

# Not offered by the guess box.
GUESS_BLOCK = set("""
porn sex sexy nude fuck fucking shit ass dick cock pussy bitch sexual anal tits
xxx naked rape milf cum slut whore boobs horny erotic escort escorts penis
vagina fucked cumshot blowjob nigger faggot
""".split())

# word -> (topic, one line shown after the round). Topics only spread the
# subjects out over the calendar.
PUZZLES: dict[str, tuple[str, str]] = {
    # --- the pandemic ---
    "zoom": ("pandemic", "A button on a camera until 2020, when it became the room where meetings happen."),
    "corona": ("pandemic", "A town in California and a crown of light, until a virus took the name in 2020."),
    "lockdown": ("pandemic", "Before 2020 it was what a school or prison did during a shooting. Then whole countries did it."),
    "distancing": ("pandemic", "Politicians used to do it from each other's remarks. In 2020 everyone did it, two metres apart."),
    "quarantine": ("pandemic", "A word for livestock and plant pests that, in 2020, came for people."),
    "masks": ("pandemic", "Costume pieces until 2020, then the thing health agencies told you to wear."),
    "variant": ("pandemic", "A technical word for one version of a thing; from 2021, one version of one virus."),
    "spike": ("pandemic", "A TV vampire's name, then the protein on a virus and the jump in a case count."),
    "virtually": ("pandemic", "It meant 'almost' until 2020. Since then it means 'over a video call'."),
    "remotely": ("pandemic", "Something you did to a machine, until it became the way people go to work."),
    "virtual": ("pandemic", "A computing term for simulated hardware, then the word for any event you attend from home."),
    "pcr": ("pandemic", "A lab technique known to biologists, then the test everyone took before a flight."),
    "mandates": ("pandemic", "Dry legislative vocabulary until the arguments over masks and vaccines."),
    "doses": ("pandemic", "Vitamins and medicines came in these; in 2021 the word belonged to vaccines."),
    "frontline": ("pandemic", "A word from war reporting and television that moved to nurses and care workers."),
    "furlough": ("pandemic", "An American budget word for unpaid government leave, until 2020 put millions on it."),
    "jab": ("pandemic", "A boxing punch that, in British headlines, became a vaccination."),
    "surge": ("pandemic", "It used to arrive with hurricanes. Since 2020 it arrives with case counts and demand."),
    "coverings": ("pandemic", "They went on floors and windows, then on faces."),
    "protocols": ("pandemic", "Technical procedures in networking and research that became safety rules for everyone."),
    "pfizer": ("pandemic", "A drug company discussed by investors, then a household name for a vaccine."),
    "shields": ("pandemic", "Mostly a surname, until face coverings and screens made it protective equipment."),
    "pivot": ("pandemic", "A mechanical part that turns; from 2019 what a business does when its plan stops working."),
    # --- politics and news ---
    "donald": ("politics", "An ordinary first name among other first names, until one man ran for president."),
    "trump": ("politics", "A name on hotels and casinos, then on a presidency."),
    "bernie": ("politics", "A friendly first name that became a campaign."),
    "floyd": ("politics", "A first name among first names, until Minneapolis in May 2020."),
    "powell": ("politics", "A surname that became shorthand for the US central bank once he chaired it."),
    "harris": ("politics", "One of the most common surnames in English, then a candidate for president."),
    "mueller": ("politics", "A surname that turned into an investigation."),
    "kaepernick": ("politics", "A quarterback described in yards and touchdowns, then in protest."),
    "capitol": ("politics", "The building where bills were passed, then the building that was stormed."),
    "insurrection": ("politics", "A word from history books about empires and revolutions, pulled into American politics."),
    "greta": ("politics", "A first name, then a teenage climate activist."),
    "cliff": ("politics", "In 2014 it was fiscal: a budget deadline in Washington. Then it went back to being rock."),
    "sandy": ("politics", "The 2012 hurricane faded and the word went back to the beach."),
    "drone": ("politics", "A weapon over Afghanistan, then a camera anyone could fly."),
    "tea": ("politics", "In 2014 it came with 'party' and Republicans. Then it went back to being a drink."),
    "irma": ("politics", "An old-fashioned first name until the 2017 hurricane."),
    "dorian": ("politics", "A first name until the 2019 hurricane."),
    "boris": ("politics", "A first name heard across Europe, then one British politician on his way to prime minister."),
    "maga": ("politics", "Half of a martial art's name, then four letters on a red cap."),
    "flynn": ("politics", "A surname until a national security adviser resigned in 2017."),
    "gen": ("culture", "Short for 'general' in army news, then short for 'generation', as in Z."),
    "biden": ("politics", "A vice president listed among senators, then one half of a presidential race."),
    # --- crypto ---
    "wallet": ("crypto", "Leather in your pocket, then software holding coins."),
    "miners": ("crypto", "People who dig coal, then computers that produce bitcoin."),
    "token": ("crypto", "A programming term for a piece of text or access key, then a thing you can trade."),
    "exchanges": ("crypto", "In 2014, the US health insurance marketplaces. Then the places that trade crypto."),
    "ledger": ("crypto", "A surname, best known from an actor, then the record at the heart of every blockchain."),
    "fiat": ("crypto", "An Italian car, until crypto people needed a word for ordinary money."),
    "coin": ("crypto", "Silver, stamps and collectors, then something with a volatile price chart."),
    "ripple": ("crypto", "What water does, then the name of a cryptocurrency."),
    "tether": ("crypto", "A cable that attaches one device to another, then a coin pegged to the dollar."),
    "staking": ("crypto", "Claiming something, then locking up coins to earn more."),
    "ether": ("crypto", "A chemical compound, then the currency of Ethereum."),
    "meme": ("crypto", "A joke passed around forums, then a kind of coin."),
    "avalanche": ("crypto", "A hockey team from Colorado, then a blockchain."),
    "terra": ("crypto", "Latin for the Earth, then a crypto ecosystem that collapsed in 2022."),
    "decentralized": ("crypto", "A word from political theory and management, taken over by blockchains."),
    "crypto": ("crypto", "It used to be short for cryptography, among malware and Linux. Then it meant money."),
    "ada": ("crypto", "The disability act and a first name, then the ticker of a cryptocurrency."),
    # --- products and platforms ---
    "alexa": ("tech", "A girl's name among girls' names, until Amazon gave it to a speaker."),
    "telegram": ("tech", "A message your great-grandmother received, then a messaging app."),
    "slack": ("tech", "Loose rope, then the chat tool your office runs on."),
    "stripe": ("tech", "A line on a shirt, then the company that processes the payment."),
    "discord": ("tech", "Disagreement and strife, then a chat app."),
    "pixel": ("tech", "A dot on a sensor, then a phone made by Google."),
    "vivo": ("tech", "As in 'in vivo', a biology term; then a Chinese phone brand."),
    "meta": ("tech", "A tag in web page code, until Facebook renamed itself in 2021."),
    "netflix": ("tech", "In 2014 it was discussed as an app on devices. Then it was discussed as shows."),
    "uber": ("tech", "German-flavoured slang for 'very', then a car you call from your phone."),
    "echo": ("tech", "A command that prints text back at you, then a speaker that answers."),
    "twitch": ("tech", "What a muscle does, then where people watch others play games."),
    "peloton": ("tech", "The main pack in a bike race, then an exercise bike with a screen."),
    "alphabet": ("tech", "Letters and languages, until Google made it the name of its parent company in 2015."),
    "react": ("tech", "To respond to something, then a JavaScript library."),
    "flutter": ("tech", "What a heart does, then Google's toolkit for building apps."),
    "eclipse": ("tech", "In 2014 the web knew it as a programming tool. The 2017 solar eclipse gave it back to the sky."),
    "webb": ("tech", "A surname, then a space telescope."),
    "starship": ("tech", "Science fiction, then an actual rocket."),
    "autopilot": ("tech", "A system in aircraft, then a feature in a car."),
    "ev": ("tech", "A camera exposure setting, then an electric vehicle."),
    "streaming": ("tech", "A technical way of sending video, then simply how films and sport are watched."),
    # --- AI ---
    "claude": ("ai", "A French first name, then an AI model."),
    "gemini": ("crypto", "A NASA programme in 2014; then horoscopes and a crypto exchange took the word."),
    "copilot": ("ai", "The second person in a cockpit, then Microsoft's AI assistant."),
    "llama": ("ai", "An animal from the Andes, then a family of open language models."),
    "artificial": ("ai", "The opposite of natural or organic, until 'intelligence' took the word over."),
    "machine": ("ai", "Printers and tape drives, then 'learning'."),
    "assistants": ("ai", "People hired to help in an office, then 'virtual' ones: remote workers and software."),
    "ml": ("ai", "Millilitres in a lab, then machine learning."),
    "diffusion": ("ai", "Molecules spreading through a membrane, then a way of generating images."),
    "gpt": ("ai", "Three letters from disk-partitioning manuals, when they meant anything at all, until 2023."),
    # --- marketing and the web ---
    "funnel": ("web", "A cone for pouring liquids, then a marketer's picture of how visitors become buyers."),
    "landing": ("web", "What aircraft do, then the page an advert sends you to."),
    "leads": ("web", "What the team in front does, then potential customers."),
    "cookies": ("web", "Baked with chocolate, then the thing every website asks you to accept."),
    "bounce": ("web", "What a ball does, then the share of visitors who leave at once."),
    "engagement": ("web", "A diplomatic or personal commitment, then a number on a social media dashboard."),
    "viral": ("web", "About viruses and infection, then about posts that spread."),
    "creators": ("web", "People who made comics and cartoons, then anyone with a following."),
    "viewers": ("web", "The audience of television networks, then of channels and feeds."),
    "posts": ("web", "Replies on a forum, then what you publish on social media."),
    "hacks": ("web", "Software workarounds, then tips and tricks for everyday life."),
    "drip": ("web", "What a tap does, then a slow series of marketing emails."),
    "thread": ("web", "A forum conversation in 2014. As forums faded from the web, it went back to needle and yarn."),
    "controller": ("web", "Hardware that runs a device, then, under Europe's 2018 privacy law, whoever decides what happens to your data."),
    "legitimate": ("web", "A word for arguments, until privacy notices needed 'legitimate interest' in 2018."),
    "erase": ("web", "What you did to a disk, then a right you have over your personal data."),
    "subscription": ("web", "A newsletter you signed up for, then the monthly fee for everything."),
    "keywords": ("web", "A line at the top of an academic paper, then what search marketers chase."),
    # --- work, life and culture ---
    "gig": ("culture", "A band's show, then a way of working without a contract."),
    "mvp": ("culture", "Most valuable player, then minimum viable product."),
    "circular": ("culture", "A shape, then an economy that reuses what it makes."),
    "weighted": ("culture", "A statistical average, then a blanket."),
    "gut": ("culture", "Slang for the stomach, then a field of health advice."),
    "inclusion": ("culture", "Being listed in something, then the I in DEI."),
    "courier": ("culture", "The name of a local newspaper, then the person with your parcel."),
    "dispatch": ("culture", "Police sending a car, then a shop sending your order."),
    "oat": ("culture", "A grain among grains, then a milk."),
    "barbie": ("culture", "A doll, then a 2023 film."),
    "oppenheimer": ("culture", "An investment bank quoted in market news, then a 2023 film."),
    "coaching": ("culture", "Football and basketball staff, then mentoring for your career and mindset."),
    "intentional": ("culture", "A legal and philosophical word for 'on purpose', then a way to live."),
    "chain": ("culture", "A group of shops, then the route goods take to reach them."),
    "beard": ("culture", "Part of a man's description in a story, then a thing with its own oils and shampoos."),
    # --- words that did not exist (kind: new) ---
    "covid": ("pandemic", "Not a word before 2020."),
    "brexit": ("politics", "Coined for a 2016 referendum."),
    "tiktok": ("tech", "The app took off outside China in 2019."),
    "chatgpt": ("ai", "Released in November 2022, everywhere by 2023."),
    "nft": ("crypto", "Three letters that sold a lot of pictures in 2021."),
    "blockchain": ("crypto", "The idea behind bitcoin became a word of its own in 2016."),
    "metaverse": ("tech", "A science fiction word until Facebook bet its name on it in 2021."),
    "emojis": ("culture", "The pictures were around earlier; the English plural settled in 2016."),
    "pickleball": ("culture", "A paddle sport from the 1960s that the web only noticed in 2016."),
    "keto": ("culture", "The low-carb diet became a search term of its own in 2017."),
    "gdpr": ("web", "Europe's privacy law, written about from 2017 and in force from May 2018."),
    "fortnite": ("tech", "A game released in 2017 that a generation played by 2018."),
    "airpods": ("tech", "Apple's wireless earphones went on sale at the end of 2016; the web was writing about them by 2018."),
    "ozempic": ("culture", "A diabetes drug that became famous for weight loss."),
    "ransomware": ("tech", "Malware that locks your files until you pay; the word spread with the attacks of 2016."),
    "chatbot": ("ai", "The 2017 wave of customer-service bots, years before the ones that could write."),
    "ethereum": ("crypto", "The second cryptocurrency, in the news from the 2017 boom."),
    "fintech": ("tech", "Finance plus technology, a startup category by 2016."),
    "zika": ("pandemic", "A virus named after a forest in Uganda; the 2016 outbreak made it news."),
    "openai": ("ai", "The lab was founded in 2015; the web started writing about it in 2022."),
    "midjourney": ("ai", "An image generator launched in 2022."),
    "substack": ("web", "A newsletter platform that writers moved to around 2022."),
    "patreon": ("web", "A way to pay creators directly, in common use by 2016."),
    "monkeypox": ("pandemic", "A rare disease that made headlines with the 2022 outbreak."),
}

# Scored well, removed by hand. Kept here so a regeneration does not tempt
# anyone to add them back.
REMOVED = {
    # where the word landed is spam, SEO or machine prose, not English changing
    "crusher": "mining-machinery spam", "crushing": "mining-machinery spam", "ore": "mining-machinery spam",
    "cone": "mining-machinery spam", "jaw": "mining-machinery spam", "mill": "mining-machinery spam",
    "crack": "pirated-software spam", "binary": "binary-options spam", "installment": "payday-loan spam",
    "erie": "insurance spam", "dumpster": "local-services SEO", "junk": "local-services SEO",
    "opener": "local-services SEO", "packers": "local-services SEO", "garage": "local-services SEO",
    "booster": "pill spam", "delta": "cannabis spam", "hemp": "cannabis spam", "cbd": "cannabis spam",
    "psychedelic": "cannabis spam", "mushroom": "cannabis spam", "angel": "numerology spam",
    "joker": "casino", "royale": "casino", "reels": "casino", "tiger": "casino", "twist": "casino",
    "victories": "casino", "catcher": "casino", "stacked": "casino", "winning": "casino", "chips": "casino",
    "fake": "replica-watch spam", "dating": "dating spam", "trans": "clue lists are adult-site vocabulary",
    "conclusion": "machine prose", "symphony": "machine prose", "appeal": "machine prose",
    "foster": "machine prose", "swift": "machine prose", "witness": "machine prose", "goodbye": "machine prose",
    "spark": "machine prose", "aids": "machine prose; and a disease is not a game",
    # the crawl changed (sports wires, patents and forum furniture left), with nothing in the world to point at
    "rays": "sports wire left the crawl", "era": "sports wire left the crawl", "rbi": "sports wire left the crawl",
    "starter": "sports wire left the crawl", "touchdown": "sports wire left the crawl",
    "bulldogs": "sports wire left the crawl", "mls": "sports wire left the crawl", "saves": "sports wire left the crawl",
    "switch": "patent text left the crawl", "resilient": "patent text left the crawl", "pub": "statute citations left the crawl",
    "haven": "tokenizer artefact (haven't)", "viewpoint": "site disclaimers left the crawl",
    # nothing to guess from, or junk clues
    "barrett": "surname with surnames on both sides", "harvey": "surname with first names on both sides",
    "chang": "surname; lands in translated web novels", "tracing": "junk clue list", "saas": "junk clue list",
    "lit": "junk clue list", "woke": "junk clue list", "isis": "war vocabulary on both sides",
    "moderna": "not in use before 2018; the 'then' clue is noise", "qanon": "too rare before 2020 to have a 'then'",
    "wordle": "another game's name", "onlyfans": "adult", "omegle": "adult neighbours",
    "gummies": "pill spam", "kratom": "drug spam",
    "swipe": "lands in dating spam", "tinder": "lands in dating spam", "reno": "half phone, half other cities",
    "hustle": "junk clue list", "pod": "junk clue list", "bard": "junk 'then' clue", "nano": "junk 'now' clue",
    "minimalist": "junk 'then' clue", "pitch": "sports wire left the crawl", "rehab": "sports wire left the crawl",
    "seniors": "sports wire left the crawl", "conversions": "clues contain the answer's stem",
    "vaccinated": "clues contain the answer's stem", "restrictions": "clues contain the answer's stem",
    "mining": "clues contain the answer's stem",
    # the story is true but the computed year contradicts it
    "wuhan": "year computes to 2016", "isolation": "year computes to 2018", "reopen": "year computes to 2019",
    "kavanaugh": "year computes to 2016", "prompts": "year computes to 2018, before chat models",
    "airdrop": "too rare in some years", "omicron": "too rare in some years",
    # removed after blind playtesting: the clues gave no fair route to the answer
    "sanders": "surname; both clues point at other politicians", "bio": "vague clues on both sides",
    "bot": "vague clues on both sides", "impressions": "the 'then' clue is four filler adjectives",
    "weinstein": "clue names another man; and a sex-crime case is not a game",
    "epstein": "a sex-crime case is not a game",
    "lockdowns": "duplicate of lockdown", "defi": "one crypto arrival too many",
}

assert not set(PUZZLES) & set(REMOVED), set(PUZZLES) & set(REMOVED)


def clue_ok(w: str) -> bool:
    return len(w) >= 3 and w.isascii() and w.isalpha() and w not in CLUE_BLOCK


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=ROOT / "web" / "public" / "data" / "packed")
    ap.add_argument("--out", type=Path, default=ROOT / "web" / "lib" / "puzzles.json")
    args = ap.parse_args()

    ny = len(YEARS)
    words = json.load(open(find(args.data, "space_index.json")))["words"]
    n = len(words)
    ix = {w: i for i, w in enumerate(words)}
    V = np.memmap(find(args.data, "vecs.bin"), dtype="<f4", mode="r", shape=(n, ny, EMBEDDING_DIM))
    F = np.fromfile(find(args.data, "space_freq.bin"), dtype="<f4").reshape(ny, n).T
    present = F >= PRESENT_PM
    always = present.all(1)

    def unit(a):
        return a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-9)

    # Landmarks: words common enough to be stable and recognisable as clues.
    lm_idx = np.array([i for i in np.where((F.mean(1) >= LANDMARK_FREQ_PM) & always)[0] if clue_ok(words[i])])
    LV = unit(np.array(V[lm_idx]))
    L_first = unit(LV[:, :EDGE_YEARS].mean(1))
    L_last = unit(LV[:, ny - EDGE_YEARS:].mean(1))

    def pick(word: str, a: np.ndarray, b: np.ndarray | None) -> list[str]:
        out: list[str] = []
        for j in np.argsort(-(a - 0.5 * b if b is not None else a)):
            w = words[lm_idx[j]]
            if related(w, word) or any(related(w, o) for o in out):
                continue
            out.append(w)
            if len(out) == CLUE_WORDS:
                break
        return out

    def changepoint(v: np.ndarray) -> tuple[float, int]:
        S = v @ v.T
        best, bk = -1.0, 0
        for k in range(MIN_SIDE, ny - MIN_SIDE + 1):
            nb = ny - k
            wa = (S[:k, :k].sum() - k) / (k * (k - 1))
            wb = (S[k:, k:].sum() - nb) / (nb * (nb - 1))
            sc = min(wa, wb) - S[:k, k:].mean()
            if sc > best:
                best, bk = sc, k
        return float(best), bk

    puzzles, dropped = [], []
    for word, (topic, why) in PUZZLES.items():
        if word not in ix:
            dropped.append((word, "not in the vocabulary"))
            continue
        i = ix[word]
        v = unit(np.array(V[i]))
        if always[i]:
            score, k = changepoint(v)
            if score < MIN_SCORE:
                dropped.append((word, f"changepoint score {score:.3f} < {MIN_SCORE}"))
                continue
            a, b = min(k, EDGE_YEARS), max(k, ny - EDGE_YEARS)
            pre, post = unit(v[:a].mean(0)), unit(v[b:].mean(0))
            L1, L2 = unit(LV[:, :a].mean(1)), unit(LV[:, b:].mean(1))
            s_then, s_now = L1 @ pre, L2 @ post
            then, now = pick(word, s_then, s_now), pick(word, s_now, s_then)
            t = tag(word, then, now)
            if t != "world":
                dropped.append((word, f"tagged {t}"))
                continue
            puzzles.append({"w": word, "kind": "flip", "year": int(YEARS[k]), "then": then, "now": now,
                            "thenYears": [int(YEARS[0]), int(YEARS[a - 1])],
                            "nowYears": [int(YEARS[b]), int(YEARS[-1])], "topic": topic, "why": why,
                            "s": round(score, 3)})
        else:
            first = int(present[i].argmax())
            if first < 2 or not present[i, first:].all():
                dropped.append((word, "neither in use all twelve years nor a clean arrival"))
                continue
            b = max(first, ny - EDGE_YEARS)
            post = unit(v[b:].mean(0))
            now = pick(word, unit(LV[:, b:].mean(1)) @ post, None)
            puzzles.append({"w": word, "kind": "new", "year": int(YEARS[first]), "then": [], "now": now,
                            "thenYears": [int(YEARS[0]), int(YEARS[first - 1])],
                            "nowYears": [int(YEARS[b]), int(YEARS[-1])], "topic": topic, "why": why,
                            "s": 0})

    # Calendar order: shuffled once, then spread so one subject never runs
    # three days in a row. Changing the pool reshuffles the calendar.
    rng = random.Random(SEED)
    rest = puzzles[:]
    rng.shuffle(rest)
    order: list[dict] = []
    while rest:
        recent = [p["topic"] for p in order[-2:]]
        recent_new = any(p["kind"] == "new" for p in order[-3:])
        j = next((j for j, p in enumerate(rest)
                  if p["topic"] not in recent and not (recent_new and p["kind"] == "new")), 0)
        order.append(rest.pop(j))

    # The guess box: the most frequent plain words, plus every answer.
    freq_rank = np.argsort(-F.mean(1))
    guess = []
    for i in freq_rank:
        w = words[i]
        if len(w) >= 2 and w.isascii() and w.isalpha() and w not in GUESS_BLOCK:
            guess.append(w)
            if len(guess) == GUESS_LIST:
                break
    # Kept in frequency order so the box suggests common words first.
    guess += sorted({p["w"] for p in order} - set(guess))

    out = {"puzzles": [{k: v for k, v in p.items() if k not in ("topic", "s")} for p in order], "guess": guess}
    args.out.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    print(f"wrote {args.out} ({args.out.stat().st_size:,} bytes): {len(order)} puzzles, {len(guess)} guess words")
    for p in order:
        print(f"{p['w']:<14}{p['kind']:<5}{p['year']}  {p['s']:<6} {' '.join(p['then']):<42} -> {' '.join(p['now'])}")
    for w, r in dropped:
        print(f"DROPPED {w}: {r}")


if __name__ == "__main__":
    main()
