import type { Metadata } from "next";
import Link from "next/link";
import insights from "@/lib/insights.json";
import { Register } from "@/components/findings/story/Register";
import { Captured } from "@/components/findings/story/Captured";
import { Tides } from "@/components/findings/story/Tides";
import { Scale, Unmoved } from "@/components/findings/story/Unmoved";
import { Share } from "@/components/Share";
import { BLUE, PINK, fmt } from "@/components/findings/story/util";

const title = "Findings, in motion — WordDrift";
const description =
  "Twelve years of the web, played back: 91 words lighting up after 2022, old words crossing over to crypto and casinos, eight waves of spam on one timeline, and the words that refused to move.";
export const metadata: Metadata = { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };

const YEARS = insights.years;
const LAST = YEARS.length - 1;

function Head({ n, name, children, lede, share }: { n: string; name: string; children: React.ReactNode; lede: React.ReactNode; share: string }) {
  return (
    <>
      <div className="eyebrow">
        <b>{n}</b> {name}
      </div>
      <div className="mt-8 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] gap-x-16 gap-y-5 lg:items-end">
        <h2 className="font-display text-[clamp(38px,6vw,92px)] leading-[0.95] tracking-[-0.015em]">{children}</h2>
        <div className="lg:pb-2">
          <p className="text-foreground/65 text-base sm:text-lg leading-relaxed">{lede}</p>
          <div className="mt-5">
            <Share path={`/findings/story#${name.replace(/^the /, "").replace(/ /g, "-")}`} line={share} quiet />
          </div>
        </div>
      </div>
    </>
  );
}

const TIDE_GROUPS = [
  { kind: "rose", name: "Waves of spam", note: "Each kind of page flooded the crawl in its own year, and most drained away again. Read down the rows: the peaks step to the right." },
  { kind: "left", name: "What the crawl stopped collecting", note: "Sports wires, patent texts and datelined news made up a large share of the 2014 sample. By 2018 they were mostly gone, which is a change in the sample and not in English." },
  { kind: "event", name: "Things that happened", note: "For comparison: the same measure for four subjects that people really did start writing about." },
];

export default function FindingsStoryPage() {
  const m = insights.machine;
  const base = YEARS.indexOf(m.base);
  const times = m.sum[LAST] / m.sum[base];
  const all = [...m.words, ...m.rest];
  const moved = insights.captured.flatMap((t) => t.words.map((x) => ({ w: x.w, same: x.same })));
  const movedLo = Math.min(...moved.map((x) => x.same));
  const movedHi = Math.max(...moved.map((x) => x.same));
  const ref = insights.stayedRef;

  return (
    <main className="flex-1 pt-28 sm:pt-36 pb-24">
      <section className="page">
        <span className="kicker">
          <span className="kicker-dot" />
          findings · 2014 → 2025
        </span>
        <Link href="/findings" className="ml-4 font-mono text-xs text-foreground/55 underline underline-offset-4 hover:text-accent transition-colors">
          plain version →
        </Link>
        <h1 className="mt-6 font-display text-[clamp(44px,8vw,124px)] leading-[0.92] tracking-[-0.02em] max-w-5xl">
          What the words did <em className="text-gold-violet">together.</em>
        </h1>
        <p className="mt-6 text-foreground/65 text-base sm:text-xl max-w-2xl leading-relaxed">
          One word changing is a story. Hundreds changing the same way in the same year is a force. Four of them show
          up in twelve years of the web.
        </p>
      </section>

      {/* 01 the new register */}
      <section id="new-register" className="page mt-24 sm:mt-32 scroll-mt-24">
        <Head
          n="01"
          name="the new register"
          share={`${m.n} words crept up on the web for eight years, then rose ${times.toFixed(1)}× in three.`}
          lede={
            <>
              These {m.n} words kept their meaning. They were picked by one rule: at least three times as common in{" "}
              {YEARS[LAST]} as in {m.base}, with the same neighbours in both years. Casino terms and the subject words “ai” and “generative” were left out.
            </>
          }
        >
          {m.n} words crept up for eight years, then rose <em className="text-gold-violet">{times.toFixed(1)}× in three.</em>
        </Head>
        <div className="mt-10">
          <Register years={YEARS} base={m.base} words={all} sum={m.sum} />
        </div>
        <details className="mt-6 group">
          <summary className="cursor-pointer font-mono text-xs uppercase tracking-[0.16em] text-foreground/60 hover:text-foreground">
            The figures for all {m.n} words
          </summary>
          <ul className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-x-6 gap-y-3 font-mono text-xs text-foreground/55 tabular-nums">
            {all.map((x) => (
              <li key={x.w} className="min-w-0">
                <Link href={`/w/${encodeURIComponent(x.w)}`} className="block truncate text-sm text-foreground/90 hover:text-accent transition-colors">
                  {x.w}
                </Link>
                {x.x.toFixed(1)}× · {fmt(x.pm[base])} → {fmt(x.pm[LAST])}
              </li>
            ))}
          </ul>
        </details>
        <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          The words above are in alphabetical order. The list of figures runs from the steepest rise down and gives
          uses per million words in {m.base} and {YEARS[LAST]}. The crawl cannot say who or what wrote a page; it shows that this register grew
          slowly from {YEARS[0]} to {m.base} and then spread faster than any subject charted below.
        </p>
      </section>

      {/* 02 captured */}
      <section id="captured" className="page mt-28 sm:mt-40 scroll-mt-24">
        <Head
          n="02"
          name="captured"
          share="A new subject does not only bring new words. It takes old ones: claude, slack, tether."
          lede="For each subject, every word was scored on how far it moved towards it. These moved furthest. Many were ordinary words or names that a product took over. Each chart follows one word, year by year, away from its old company and towards the subject."
        >
          A new subject does not only bring new words. <em className="text-gold-violet">It takes old ones.</em>
        </Head>
        <div className="mt-10">
          <Captured topics={insights.captured} years={YEARS} />
        </div>
        <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: PINK }} />
          company the word kept in 2014–16
          <span className="inline-block w-1.5 h-1.5 rounded-full ml-4 mr-1.5 align-middle" style={{ background: BLUE }} />
          company it kept in the last shaded year. The thin line is the word’s cosine similarity, each year, to the centre of
          its three 2014–16 companions; the thick line is its similarity to the centre of the subject’s four seed words in the
          shaded years. Every chart runs from 0 to 0.85, values below zero are drawn at zero, and the year on the axis is the
          first from which the word stayed closer to the subject. The four seed words per subject were chosen by hand.
          The lists were computed, and a handful of false matches were then removed by hand.
        </p>
      </section>

      {/* 03 tides */}
      <section id="tides" className="page mt-28 sm:mt-40 scroll-mt-24">
        <Head
          n="03"
          name="tides"
          share="Some of what moved on the web was never English. The crawl itself changed."
          lede="Common Crawl is a sample of the web, and the sample has weather. Whole kinds of page arrive and leave, and they drag word counts with them."
        >
          Some of what moved <em className="text-gold-violet">was never English.</em>
        </Head>
        <Tides tides={insights.tides} years={YEARS} groups={TIDE_GROUPS} />
        <p className="mt-4 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          Each row adds up the listed words, in uses per million words. All rows share the years; each has its own
          vertical scale, from zero to its highest year, which is the labelled point. The families and their words were
          chosen by hand; the counts are computed.
        </p>
      </section>

      {/* 04 unmoved */}
      <section id="unmoved" className="page mt-28 sm:mt-40 scroll-mt-24">
        <Head
          n="04"
          name="unmoved"
          share="The words that did not move: karen, prompt and others still mean what they meant in 2014."
          lede="Each of these picked up a famous new sense in the last decade. Across the whole web, the old sense still outweighs it."
        >
          The words that <em className="text-gold-violet">did not move.</em>
        </Head>
        <div className="stage mt-10 p-5 sm:p-8">
          <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/55">
            how alike a word’s 2014–16 and 2023–25 positions are
          </div>
          <div className="mt-5">
            <Scale stayed={insights.stayed} moved={moved} median={ref.median} />
          </div>
        </div>
        <div className="mt-6">
          <Unmoved stayed={insights.stayed} median={ref.median} y0={YEARS[0]} y1={YEARS[LAST]} />
        </div>
        <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          A word has one position per year here, the average of all its uses. A new sense has to become the main one
          before the word moves. These candidates were picked by hand; each stayed above 0.75 similarity between its
          2014–16 and 2023–25 positions, and candidates that did not were dropped. The bar under each word is that
          similarity; the tick on it is the median, {ref.median.toFixed(2)}, of the {ref.n.toLocaleString("en-US")}{" "}
          words present in every year at {ref.minPm} or more uses per million on average. The captured words in 02
          range from {movedLo.toFixed(2)} to {movedHi.toFixed(2)}. Lines join neighbours that appear in both years.
        </p>
      </section>
    </main>
  );
}
