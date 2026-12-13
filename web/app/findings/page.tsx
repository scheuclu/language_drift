import type { Metadata } from "next";
import Link from "next/link";
import insights from "@/lib/insights.json";
import pairs from "@/lib/pairs.json";
import { ROLE_INK } from "@/lib/journey";
import { Series } from "@/components/findings/Series";

const title = "Findings — WordDrift";
const description =
  "Patterns across thousands of words in twelve years of the web: the vocabulary that quadrupled after 2022, the words crypto and the pandemic captured, the tides of spam, and the words that refused to move.";
export const metadata: Metadata = { title, description, openGraph: { title, description }, twitter: { title, description } };

const YEARS = insights.years;
const LAST = YEARS.length - 1;
const fmt = (v: number) => (v >= 100 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(0) : v.toFixed(1));
const W = ({ w, className = "" }: { w: string; className?: string }) => (
  <Link href={`/w/${encodeURIComponent(w)}`} className={`hover:text-accent transition-colors ${className}`}>
    {w}
  </Link>
);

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

const TIDE_GROUPS: { kind: string; name: string; note: string }[] = [
  { kind: "rose", name: "Waves of spam", note: "Each kind of page flooded the crawl in its own year, and most drained away again." },
  { kind: "left", name: "What the crawl stopped collecting", note: "Sports wires, patent texts and datelined news made up a large share of the 2014 sample. By 2018 they were mostly gone, which is a change in the sample and not in English." },
  { kind: "event", name: "Things that happened", note: "For comparison: the same measure for four subjects that people really did start writing about." },
];

export default function FindingsPage() {
  const m = insights.machine;
  const base = YEARS.indexOf(m.base);
  const times = m.sum[LAST] / m.sum[base];
  const flat = m.sum[0];

  return (
    <main className="flex-1 pt-28 sm:pt-36 pb-24">
      <section className="page">
        <span className="kicker">
          <span className="kicker-dot" />
          findings · 2014 → 2025
        </span>
        <Link href="/findings/story" className="ml-4 font-mono text-xs text-foreground/55 underline underline-offset-4 hover:text-accent transition-colors">
          animated version →
        </Link>
        <h1 className="mt-6 font-display text-[clamp(44px,8vw,124px)] leading-[0.92] tracking-[-0.02em] max-w-5xl">
          What the words did <em className="text-gold-violet">together.</em>
        </h1>
        <p className="mt-6 text-foreground/65 text-base sm:text-xl max-w-2xl leading-relaxed">
          One word changing is a story. Hundreds changing the same way in the same year is a force. Four of them show
          up in twelve years of the web.
        </p>
      </section>

      {/* 01 machine prose */}
      <section className="page mt-24 sm:mt-32">
        <Head
          n="01"
          name="the new register"
          lede={
            <>
              These {m.n} words kept their meaning. They were picked by one rule: at least three times as common in{" "}
              {YEARS[LAST]} as in {m.base}, with the same neighbours in both years. Casino terms and the subject words “ai” and “generative” were left out.
            </>
          }
        >
          {m.n} words crept up for eight years, then rose <em className="text-gold-violet">{times.toFixed(1)}× in three.</em>
        </Head>

        <div className="stage mt-10 p-5 sm:p-8 xl:p-10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/55">
              combined uses per million words
            </div>
            <div className="font-mono text-xs text-foreground/55">
              {fmt(flat)} in {YEARS[0]} · {fmt(m.sum[base])} in {m.base} · {fmt(m.sum[LAST])} in {YEARS[LAST]}
            </div>
          </div>
          <div className="mt-4">
            <Series
              years={YEARS}
              pm={m.sum}
              height={320}
              mark={{ year: m.base, label: `ChatGPT released, Nov ${m.base}` }}
              labelEnd
              title={`Combined frequency of ${m.n} words`}
            />
          </div>
        </div>

        <div className="mt-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-x-8 gap-y-6">
          {m.words.map((x) => (
            <Link key={x.w} href={`/w/${encodeURIComponent(x.w)}`} className="group block min-w-0">
              <div className="font-display text-2xl sm:text-[28px] leading-tight truncate group-hover:text-accent transition-colors">
                {x.w}
              </div>
              <div className="mt-1 font-mono text-xs text-foreground/55 tabular-nums">
                <span className="text-accent">{x.x.toFixed(1)}×</span> · {fmt(x.pm[base])} → {fmt(x.pm[LAST])}
              </div>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          Showing the {m.words.length} steepest of {m.n}. Figures under each word are uses per million words in {m.base}{" "}
          and {YEARS[LAST]}. The crawl cannot say who or what wrote a page; it shows that this register grew slowly
          from {YEARS[0]} to {m.base} and then spread faster than any subject charted below.
        </p>
      </section>

      {/* 02 captured */}
      <section className="page mt-28 sm:mt-40">
        <Head
          n="02"
          name="captured"
          lede="For each subject, every word was scored on how far it moved towards it. These moved furthest. Many were ordinary words or names that a product took over."
        >
          A new subject does not only bring new words. <em className="text-gold-violet">It takes old ones.</em>
        </Head>
        <div className="mt-10 grid md:grid-cols-2 gap-6">
          {insights.captured.map((t) => (
            <div key={t.id} className="panel p-6 sm:p-8">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="font-display text-4xl sm:text-5xl leading-none">{t.title}</h3>
                <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-foreground/45 tabular-nums shrink-0">
                  {t.words.length} words
                </div>
              </div>
              <div className="mt-2 font-mono text-xs text-foreground/50">measured against: {t.seeds.join(", ")}</div>
              <ul className="mt-6 divide-y divide-white/[0.06]">
                {t.words.slice(0, 10).map((x) => (
                  <li key={x.w} className="py-2.5 grid sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-x-4 gap-y-0.5 items-baseline">
                    <W w={x.w} className="font-display text-2xl sm:text-[28px] leading-tight truncate" />
                    <div className="font-mono text-xs sm:text-[13px] text-foreground/55 leading-relaxed min-w-0">
                      <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: ROLE_INK.left }} />
                      {x.from.slice(0, 2).join(", ")}
                      <span className="mx-1.5 text-foreground/30">→</span>
                      <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: ROLE_INK.joined }} />
                      <span className="text-foreground/85">{x.to.slice(0, 2).join(", ")}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: ROLE_INK.left }} />
          company the word kept in 2014–16
          <span className="inline-block w-1.5 h-1.5 rounded-full ml-4 mr-1.5 align-middle" style={{ background: ROLE_INK.joined }} />
          company it keeps now. The four seed words per subject were chosen by hand. The lists were computed, and a handful of false matches were then removed by hand.
        </p>
      </section>

      {/* 03 tides */}
      <section className="page mt-28 sm:mt-40">
        <Head
          n="03"
          name="tides"
          lede="Common Crawl is a sample of the web, and the sample has weather. Whole kinds of page arrive and leave, and they drag word counts with them."
        >
          Some of what moved <em className="text-gold-violet">was never English.</em>
        </Head>
        {TIDE_GROUPS.map((g) => (
          <div key={g.kind} className="mt-12">
            <h3 className="font-display text-3xl sm:text-4xl">{g.name}</h3>
            <p className="mt-2 text-sm sm:text-base text-foreground/55 max-w-2xl leading-relaxed">{g.note}</p>
            <div className="mt-6 grid sm:grid-cols-2 xl:grid-cols-4 gap-5">
              {insights.tides
                .filter((t) => t.kind === g.kind)
                .map((t) => (
                  <div key={t.label} className="panel p-5">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="font-display text-2xl leading-tight">{t.label}</div>
                      <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-foreground/45 shrink-0">
                        peak {t.peak}
                      </div>
                    </div>
                    <div className="mt-3">
                      <Series years={YEARS} pm={t.pm} height={130} labelPeak title={t.label} />
                    </div>
                    <div className="mt-3 font-mono text-[11px] leading-relaxed text-foreground/50">
                      {t.words.map((w, i) => (
                        <span key={w}>
                          {i > 0 && ", "}
                          <W w={w} />
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        ))}
        <p className="mt-8 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          Each chart adds up the listed words, in uses per million words, and has its own vertical scale starting at
          zero. The labelled point is the highest year.
        </p>
      </section>

      {/* 04 stayed */}
      <section className="page mt-28 sm:mt-40">
        <Head
          n="04"
          name="unmoved"
          lede="Each of these picked up a famous new sense in the last decade. Across the whole web, the old sense still outweighs it."
        >
          The words that <em className="text-gold-violet">did not move.</em>
        </Head>
        <div className="mt-10 border-t border-white/[0.07]">
          {insights.stayed.map((s) => (
            <div key={s.w} className="py-6 sm:py-7 border-b border-white/[0.07] grid md:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_minmax(0,1fr)] gap-x-10 gap-y-3 md:items-baseline">
              <div>
                <W w={s.w} className="font-display text-4xl sm:text-5xl leading-none" />
                <div className="mt-2 font-mono text-xs text-foreground/50">not yet: {s.sense}</div>
              </div>
              <div className="font-mono text-[13px] sm:text-sm leading-relaxed">
                <div className="text-[10px] uppercase tracking-[0.2em] text-foreground/45 mb-1">beside it in {YEARS[0]}</div>
                <span className="text-foreground/70">{s.then.join(", ")}</span>
              </div>
              <div className="font-mono text-[13px] sm:text-sm leading-relaxed">
                <div className="text-[10px] uppercase tracking-[0.2em] text-foreground/45 mb-1">beside it in {YEARS[LAST]}</div>
                <span className="text-foreground/90">{s.now.join(", ")}</span>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          A word has one position per year here, the average of all its uses. A new sense has to become the main one
          before the word moves. These candidates were picked by hand; each stayed above 0.75 similarity between its
          2014–16 and 2023–25 positions.
        </p>
      </section>

      {/* onward: pairs */}
      <section className="page mt-28 sm:mt-40">
        <Link href="/pair" className="panel block p-6 sm:p-10 group">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-foreground/55">
            <span className="text-accent mr-3">next</span>pairs
          </div>
          <div className="mt-4 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] gap-x-16 gap-y-4 lg:items-end">
            <h2 className="font-display text-[clamp(32px,5vw,72px)] leading-[0.98] tracking-[-0.015em] group-hover:text-accent transition-colors">
              And what two words did <em className="text-gold-violet">to each other.</em>
            </h2>
            <p className="text-foreground/65 text-base sm:text-lg leading-relaxed">
              {pairs.switched
                .slice(0, 3)
                .map((x) => `${x.w} left ${x.from} for ${x.to}`)
                .join("; ")}
              . Compare any two words, year by year →
            </p>
          </div>
        </Link>
      </section>
    </main>
  );
}
