import type { Metadata } from "next";
import Link from "next/link";
import pairs from "@/lib/pairs.json";
import { HERO_INK, ROLE_INK } from "@/lib/journey";
import { pairHref } from "@/lib/pair";
import { Lines } from "@/components/pairs/Lines";
import { PairForm } from "@/components/pairs/PairForm";

const title = "Pairs — WordDrift";
const description =
  "How the relationship between two words changed in twelve years of the web: words that left one partner for another, words that grew together, and words that handed their place to a successor. Compare any two.";
export const metadata: Metadata = { title, description, openGraph: { title, description }, twitter: { title, description } };

const YEARS = pairs.years;
const fpm = (v: number) => (v >= 100 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(0) : v.toFixed(1));
const f2 = (v: number) => v.toFixed(2).replace("-", "−");

// Chosen by hand, not by the search below: well-known pairs to start from.
const EXAMPLES: [string, string][] = [
  ["bitcoin", "ethereum"],
  ["instagram", "tiktok"],
  ["tesla", "ev"],
  ["trump", "biden"],
  ["remote", "working"],
  ["corona", "virus"],
  ["skype", "zoom"],
];

function Head({ n, name, children, lede }: { n: string; name: string; children: React.ReactNode; lede: React.ReactNode }) {
  return (
    <>
      <div className="eyebrow">
        <b>{n}</b> {name}
      </div>
      <div className="mt-8 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] gap-x-16 gap-y-5 lg:items-end">
        <h2 className="font-display text-[clamp(38px,6vw,92px)] leading-[0.95] tracking-[-0.015em]">{children}</h2>
        <p className="text-foreground/65 text-base sm:text-lg leading-relaxed lg:pb-2">{lede}</p>
      </div>
    </>
  );
}

const Dot = ({ ink }: { ink: string }) => <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: ink }} />;
const GRID = "mt-10 grid sm:grid-cols-2 xl:grid-cols-4 gap-5";
const open = "font-mono text-[11px] uppercase tracking-[0.16em] text-foreground/45 hover:text-accent transition-colors";

export default function PairsPage() {
  const st = pairs.stats;
  return (
    <main className="flex-1 pt-28 sm:pt-36 pb-24">
      <section className="page">
        <span className="kicker">
          <span className="kicker-dot" />
          pairs · 2014 → 2025
        </span>
        <h1 className="mt-6 font-display text-[clamp(44px,8vw,124px)] leading-[0.92] tracking-[-0.02em] max-w-5xl">
          Two words, <em className="text-gold-violet">twelve years.</em>
        </h1>
        <p className="mt-6 text-foreground/65 text-base sm:text-xl max-w-2xl leading-relaxed">
          A word’s meaning is the company it keeps. Pick any two words and see how close they sat in each year, or start from the pairs whose
          relationship changed most.
        </p>
        <div className="mt-10 max-w-3xl">
          <PairForm />
        </div>
        <div className="mt-5 flex flex-wrap items-baseline gap-x-5 gap-y-2 font-mono text-xs">
          <span className="text-foreground/45 uppercase tracking-[0.18em] text-[10px]">picked by hand</span>
          {EXAMPLES.map(([a, b]) => (
            <Link key={a + b} href={pairHref(a, b)} className="text-foreground/70 hover:text-accent transition-colors">
              {a} &amp; {b}
            </Link>
          ))}
        </div>
      </section>

      {/* 01 switched */}
      <section className="page mt-24 sm:mt-32">
        <Head
          n="01"
          name="changed partners"
          lede={
            <>
              Each of these words moved, and the move shows as two lines crossing: its similarity to an old companion falls while its similarity
              to a new one rises. The partners were found by the search, not supplied.
            </>
          }
        >
          It left one word <em className="text-gold-violet">for another.</em>
        </Head>
        <div className={GRID}>
          {pairs.switched.map((x) => (
            <div key={x.w} className="panel p-5 min-w-0">
              <div className="flex items-baseline justify-between gap-3">
                <Link href={`/w/${encodeURIComponent(x.w)}`} className="font-display text-3xl sm:text-4xl leading-none truncate hover:text-accent transition-colors">
                  {x.w}
                </Link>
                {x.year && <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-foreground/45 shrink-0">crossed {x.year}</div>}
              </div>
              <div className="mt-3">
                <Lines
                  years={YEARS}
                  series={[
                    { name: x.from, ink: ROLE_INK.left, values: x.sf },
                    { name: x.to, ink: ROLE_INK.joined, values: x.st },
                  ]}
                  height={150}
                  names
                  unit={`similarity to ${x.w}`}
                  title={`${x.w}: similarity to ${x.from} and to ${x.to}`}
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                <Link href={pairHref(x.w, x.from)} className={open}>
                  <Dot ink={ROLE_INK.left} />
                  with {x.from} →
                </Link>
                <Link href={pairHref(x.w, x.to)} className={open}>
                  <Dot ink={ROLE_INK.joined} />
                  with {x.to} →
                </Link>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          <Dot ink={ROLE_INK.left} />
          similarity to the partner it lost most
          <span className="ml-4" />
          <Dot ink={ROLE_INK.joined} />
          similarity to the partner it gained most. A word qualifies if the site already counts it as a flip, both changes are at least 0.2 and
          at least 2.5 times the usual yearly noise, and each partner is a common word (8 per million or more) that passed the filter described
          at the foot of the page. One vertical scale per card, starting at zero or below.
        </p>
      </section>

      {/* 02 together */}
      <section className="page mt-28 sm:mt-40">
        <Head
          n="02"
          name="grew together"
          lede="Pairs that began as strangers or acquaintances and ended as close neighbours. Where one of the two arrived late, the line starts in the year both were in use."
        >
          Two words that <em className="text-gold-violet">found each other.</em>
        </Head>
        <div className={GRID}>
          {pairs.together.map((x) => (
            <Link key={x.a + x.b} href={pairHref(x.a, x.b)} className="panel p-5 min-w-0 block group">
              <div className="font-display text-2xl sm:text-[28px] leading-tight break-words group-hover:text-accent transition-colors">
                {x.a} <span className="text-foreground/40">&amp;</span> {x.b}
              </div>
              <div className="mt-1 font-mono text-xs text-foreground/55 tabular-nums">
                {f2(x.from)} → <span className="text-foreground/90">{f2(x.to)}</span>
              </div>
              <div className="mt-2">
                <Lines
                  years={YEARS}
                  series={[{ name: "similarity", ink: HERO_INK, values: x.s }]}
                  height={130}
                  domain={[Math.min(0, ...x.s.filter((v): v is number => v !== null)), 0.85]}
                  unit="similarity"
                  title={`Similarity of ${x.a} and ${x.b}`}
                />
              </div>
            </Link>
          ))}
        </div>
        <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          The two figures are the average similarity in the first three and the last three years both words were in use (one year each for a
          word that arrived in 2023). A pair qualifies if it rose by at least 0.2 and at least 2.5 times the usual yearly noise, to 0.45 or
          more. Pairs are ordered by how unusual the rise is for both words, and each word appears once. All cards share one vertical scale, up
          to 0.85.
        </p>
      </section>

      {/* 03 handover */}
      <section className="page mt-28 sm:mt-40">
        <Head
          n="03"
          name="handovers"
          lede="Here the similarity is not the story. The second word now sits where the first sat in 2014–16, and the web writes about it instead."
        >
          One fades. Another <em className="text-gold-violet">takes its place.</em>
        </Head>
        <div className={GRID}>
          {pairs.handover.map((x) => (
            <Link key={x.a + x.b} href={pairHref(x.a, x.b)} className="panel p-5 min-w-0 block group">
              <div className="font-display text-2xl sm:text-[28px] leading-tight break-words group-hover:text-accent transition-colors">
                {x.a} <span className="text-foreground/40">→</span> {x.b}
              </div>
              <div className="mt-1 font-mono text-xs text-foreground/55 tabular-nums">
                {fpm(x.pa[0])} → {fpm(x.pa[x.pa.length - 1])} · {fpm(x.pb[0])} → <span className="text-foreground/90">{fpm(x.pb[x.pb.length - 1])}</span> per million
              </div>
              <div className="mt-2">
                <Lines
                  years={YEARS}
                  series={[
                    { name: x.a, ink: ROLE_INK.left, values: x.pa },
                    { name: x.b, ink: ROLE_INK.joined, values: x.pb },
                  ]}
                  height={150}
                  names
                  kind="pm"
                  unit="uses per million words"
                  title={`Frequency of ${x.a} and ${x.b}`}
                />
              </div>
              <div className="mt-2 font-mono text-[11px] text-foreground/45">
                {x.b} now vs {x.a} in 2014–16: {f2(x.t)}
              </div>
            </Link>
          ))}
        </div>
        <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          These charts show frequency, in uses per million words, with one scale per card starting at zero. A pair qualifies if the second word’s
          2023–25 position has a similarity of at least 0.5 with the first word’s 2014–16 position, the first lost at least 30% of its
          frequency, and the second is now the more common after at least doubling, arriving, or moving in from elsewhere. Each fading word is
          shown with its closest successor only.
        </p>
      </section>

      {/* method */}
      <section className="page mt-28 sm:mt-40">
        <div className="eyebrow">
          <b>04</b> how these were chosen
        </div>
        <div className="mt-8 grid lg:grid-cols-3 gap-x-12 gap-y-8 text-sm sm:text-base text-foreground/65 leading-relaxed">
          <div>
            <h3 className="font-display text-2xl sm:text-3xl text-foreground mb-3">Computed</h3>
            <p>
              Every similarity, frequency, partner, crossing year and the order of each list. The search covered {st.searched.toLocaleString("en-US")}{" "}
              words in use in all twelve years at 3 per million or more, plus {st.arrivals} late arrivals. The noise level was measured on those
              words and their ten nearest neighbours: 0.03 to 0.06 a year, depending on frequency.
            </p>
          </div>
          <div>
            <h3 className="font-display text-2xl sm:text-3xl text-foreground mb-3">Filtered by a hand-written rule</h3>
            <p>
              The crawl changed what kinds of page it holds, and that moves far more pairs than the world does. {st.genres.length} kinds of page
              were described by a few seed words each ({st.genres.join(", ")}). A word that moved towards or away from one of them, or sits
              inside one, was left out: {st.excluded.toLocaleString("en-US")} words. This also removes some famous ones, among them bitcoin,
              instagram, facebook and google. They can still be compared with the form above.
            </p>
          </div>
          <div>
            <h3 className="font-display text-2xl sm:text-3xl text-foreground mb-3">Removed by hand</h3>
            <p>
              The surviving lists were read. {st.skipped.switched} words, {st.skipped.together} pairs and {st.skipped.handover} fading words
              were struck out because their neighbours showed a cause the rule missed (regional spelling, shop and course pages), because the
              pair is a fixed phrase, or because it repeats a story already shown. Nothing was added by hand. A separate list of pairs that
              only drifted apart was dropped: nearly all of it was sports and newswire text leaving the crawl, and the real cases are the
              falling lines in section 01.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
