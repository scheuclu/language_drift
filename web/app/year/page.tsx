import type { Metadata } from "next";
import Link from "next/link";
import { KINDS, LIMITS, PAGES, SOURCES } from "@/lib/years";
import { Headline } from "@/components/year/Headline";
import { Mix } from "@/components/year/Mix";

const title = "Yearbook — WordDrift";
const description =
  "Twelve years of English on the web, one page per year: what surged, what drained away, which words arrived and which were last seen. And how much of each year was the web, not the language.";
export const metadata: Metadata = { title, description, openGraph: { title, description }, twitter: { title, description } };

export default function YearIndexPage() {
  const spamYears = PAGES.filter((p) => (p.kinds.none ?? 0) < LIMITS.moment_n / 2).length;
  return (
    <main className="flex-1 pt-28 sm:pt-36 pb-24">
      <section className="page">
        <span className="kicker">
          <span className="kicker-dot" />
          yearbook · {PAGES[0].year} → {PAGES[PAGES.length - 1].year}
        </span>
        <h1 className="mt-6 font-display text-[clamp(44px,8vw,124px)] leading-[0.92] tracking-[-0.02em] max-w-5xl">
          Twelve years, <em className="text-gold-violet">one at a time.</em>
        </h1>
        <p className="mt-6 text-foreground/65 text-base sm:text-xl max-w-2xl leading-relaxed">
          Each year gets a page and a headline. Nobody wrote the headlines: they name the three things that gained most
          uses per million words on the year before. In {spamYears} of {PAGES.length} years, most of what made the year
          distinctive was the web changing, not English.
        </p>
      </section>

      <section className="page mt-14 sm:mt-20">
        <div className="flex flex-wrap gap-x-6 gap-y-1.5 font-mono text-xs text-foreground/60">
          {KINDS.map((k) => (
            <span key={k.id} className="whitespace-nowrap">
              <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: k.ink }} />
              {k.name}
            </span>
          ))}
        </div>
        <div className="mt-6 border-t border-white/[0.07]">
          {PAGES.map((p) => (
            <Link
              key={p.year}
              href={`/year/${p.year}`}
              className="group grid lg:grid-cols-[200px_minmax(0,1fr)_minmax(0,22rem)] xl:grid-cols-[250px_minmax(0,1fr)_minmax(0,26rem)] gap-x-10 gap-y-4 py-8 sm:py-10 border-b border-white/[0.07] lg:items-center"
            >
              <div className="font-display text-7xl sm:text-8xl xl:text-[112px] leading-[0.85] text-foreground/30 tabular-nums tracking-[-0.02em] group-hover:text-accent transition-colors">
                {p.year}
              </div>
              <div className="min-w-0">
                <div className="font-display text-3xl sm:text-4xl xl:text-5xl leading-[1.05]">
                  <Headline items={p.head} />
                </div>
                {p.out.length > 0 && (
                  <div className="mt-3 font-mono text-xs sm:text-[13px] text-foreground/50 leading-relaxed">
                    shrank: {p.out.map((it) => it.w ?? SOURCES[it.g!].label).join(", ")}
                  </div>
                )}
              </div>
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/45 mb-2.5">
                  the {LIMITS.moment_n} words most particular to {p.year}
                </div>
                <Mix kinds={p.kinds} />
              </div>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          Headlines: plain type is a source of pages, with the gains of its words added up; italics are single words no
          known source explains. Bars: the {LIMITS.moment_n} words that peaked in that year and stand furthest above
          their own average, split by the source each sits closest to in that year&apos;s embedding. The{" "}
          {SOURCES.length} sources and their seed words were written by hand. Everything else on these pages is
          computed.
        </p>
      </section>
    </main>
  );
}
