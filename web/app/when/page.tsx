import type { Metadata } from "next";
import Link from "next/link";
import when from "@/lib/when.json";
import { Dater } from "@/components/when/Dater";

const title = "When was this written? — WordDrift";
const description =
  "Paste a paragraph and see which of its words carry a date: the ones that arrived, faded or multiplied on the web between 2014 and 2025. Runs in your browser. Not an AI detector.";
export const metadata: Metadata = { title, description, openGraph: { title, description }, twitter: { title, description } };

const E = when.eval;
const pct = (v: number) => `${v * 100 >= 10 ? Math.round(v * 100) : (v * 100).toFixed(1)}%`;

function Stat({ value, label, note }: { value: string; label: string; note: string }) {
  return (
    <div className="panel p-6">
      <div className="font-display text-5xl sm:text-6xl leading-none">{value}</div>
      <div className="mt-3 text-foreground/85">{label}</div>
      <div className="mt-1.5 text-sm text-foreground/50 leading-relaxed">{note}</div>
    </div>
  );
}

export default function WhenPage() {
  const families = when.families.map((f) => f.label.toLowerCase());
  return (
    <main className="flex-1 pt-28 sm:pt-36 pb-24">
      <section className="page">
        <span className="kicker">
          <span className="kicker-dot" />
          when · 2014 → 2025
        </span>
        <h1 className="mt-6 font-display text-[clamp(44px,8vw,124px)] leading-[0.92] tracking-[-0.02em] max-w-5xl">
          Which words <em className="text-gold-violet">give the year away?</em>
        </h1>
        <p className="mt-6 text-foreground/65 text-base sm:text-xl max-w-2xl leading-relaxed">
          Paste some English. The page marks every word whose use on the web changed between 2014 and 2025, and says
          what that does and does not prove about when the text was written.
        </p>
      </section>

      <section className="page mt-12 sm:mt-16">
        <Dater />
      </section>

      <section className="page mt-28 sm:mt-40">
        <div className="eyebrow">
          <b>how far to trust it</b> measured, not promised
        </div>
        <div className="mt-8 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] gap-x-16 gap-y-5 lg:items-end">
          <h2 className="font-display text-[clamp(38px,6vw,92px)] leading-[0.95] tracking-[-0.015em]">
            Words date a text. <em className="text-gold-violet">They rarely name the year.</em>
          </h2>
          <p className="text-foreground/65 text-base sm:text-lg leading-relaxed lg:pb-2">
            We tested the year fit on {E.pages.toLocaleString("en-US")} real pages from the crawl, 500 for each year,
            half to tune it and half to score it. It is a little better than guessing, and no more.
          </p>
        </div>

        <div className="mt-10 grid sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <Stat
            value={pct(E.exact)}
            label="right year"
            note={`Guessing gets ${pct(E.chanceExact)}. Within one year either side: ${pct(E.within1)}, against ${pct(E.chanceWithin1)} by guessing.`}
          />
          <Stat
            value={`${E.mae.toFixed(1)} yrs`}
            label="average miss"
            note={`Answering ${when.years[when.years.length / 2]} for every page misses by ${E.maeMiddle.toFixed(1)}. Taken as a single answer, the fit is worse than not looking.`}
          />
          <Stat
            value={`${E.effectiveYears.toFixed(1)} of 12`}
            label="years still in play"
            note="What the weights are worth after flattening them to match the record. The fit rules out less than one year in twelve."
          />
          <Stat
            value={pct(when.bags[0].exact)}
            label="right year, in the ideal case"
            note={`A 150-word sample drawn at random from one year's whole web. With 2,000 words: ${pct(when.bags[2].exact)}. A real page is about one subject, and that is the difference.`}
          />
        </div>

        <div className="mt-12 grid md:grid-cols-2 gap-x-16 gap-y-10 max-w-6xl">
          <div>
            <h3 className="font-display text-3xl sm:text-4xl">What it can tell</h3>
            <ul className="mt-4 space-y-3 text-foreground/70 leading-relaxed">
              <li>
                <span className="text-foreground">A floor.</span> {Object.keys(when.arrival).length} words are absent
                from the crawl in 2014 and common later. A text with one of them was not written before it. Only{" "}
                {pct(E.arrivalShare)} of pages carry one.
              </li>
              <li>
                <span className="text-foreground">Which words are doing the dating.</span>{" "}
                The list shows each
                word&rsquo;s twelve years of counts, so you can judge it yourself.
              </li>
              <li>
                <span className="text-foreground">A lean, sometimes.</span> Ranking pages by their fit separates those
                crawled in 2024–25 from those crawled up to 2022 in {pct(E.aucLate)} of pairs, and those from 2014–16
                from later ones in {pct(E.aucEarly)}. A coin gets 50%.
              </li>
            </ul>
          </div>
          <div>
            <h3 className="font-display text-3xl sm:text-4xl">What it cannot</h3>
            <ul className="mt-4 space-y-3 text-foreground/70 leading-relaxed">
              <li>
                <span className="text-foreground">Whether a machine wrote it.</span> The{" "}
                <Link href="/findings" className="underline underline-offset-4 decoration-white/25 hover:text-foreground">
                  {when.machine.length} words
                </Link>{" "}
                that multiplied after 2022 were all in use before, and a careful writer of any year can produce a
                paragraph full of them.
              </li>
              <li>
                <span className="text-foreground">When a page was written.</span> The counts are by the year a page was
                crawled. A page crawled in 2022 may have been written in 2009.
              </li>
              <li>
                <span className="text-foreground">Subject from date.</span> The crawl took in baseball reports and
                patents until about 2017, then waves of spam. So {when.families.reduce((s, f) => s + f.words.length, 0).toLocaleString("en-US")}{" "}
                words from those families ({families.slice(0, 5).join(", ")} and {families.length - 5} more) and{" "}
                {when.names.length.toLocaleString("en-US")} names are left out of the fit. Other subjects still leak
                through: a text about cryptocurrency reads as late whenever it was written.
              </li>
              <li>
                <span className="text-foreground">Anything before 2014 or after 2025,</span> or in a language other
                than English.
              </li>
            </ul>
          </div>
        </div>

        <p className="mt-10 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          The fit: for each of the twelve years, add up how much more or less common each distinct word of the text
          was that year than on average. Each word counts once however often it is repeated. The test pages come from
          the same crawl the counts were made from, so these figures are, if anything, flattering.
        </p>
      </section>
    </main>
  );
}
