"use client";

import { motion, type Variants } from "framer-motion";
import Link from "next/link";
import { useState } from "react";
import feed from "@/lib/feed.json";
import { ROLE_INK } from "@/lib/journey";
import { WordSearch } from "@/components/WordSearch";
import { FlipShowcase } from "@/components/FlipShowcase";

const HERO_CONTAINER: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.14, delayChildren: 0.1 } },
};
const HERO_ITEM: Variants = {
  hidden: { opacity: 0, y: 24, filter: "blur(10px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.9, ease: "easeOut" } },
};

type Tag = "world" | "new" | "prose" | "spam" | "crawl";
const TABS: { id: Tag; label: string; note: string }[] = [
  {
    id: "world",
    label: "the world",
    note: "Events, products and people that took a word somewhere new.",
  },
  {
    id: "new",
    label: "new words",
    note: "Words that were not in use before that year and stayed. Each is shown with the company it arrived in.",
  },
  {
    id: "prose",
    label: "the machines",
    note: "Words pulled into the register of software-written text: rewritten articles from about 2017 (“likewise”, “nonetheless”), language-model prose from 2023 (“a testament to”, “delve”).",
  },
  {
    id: "spam",
    label: "the spam",
    note: "Not English changing but the web changing. Casino and pill pages grew until they owned words like “glory” and “spins”.",
  },
  {
    id: "crawl",
    label: "the crawl",
    note: "Not English changing but the sample changing. Patent texts and citation lists left the crawl around 2018, and words like “apparatus” and “preferred” went back to their everyday company.",
  },
];

const COUNTS = Object.fromEntries(
  TABS.map((t) => [
    t.id,
    feed.years.reduce((n, y) => n + (t.id === "new" ? y.arrivals.length : y.words.filter((w) => w.t === t.id).length), 0),
  ]),
) as Record<Tag, number>;

const ALL_YEARS = Array.from({ length: 12 }, (_, i) => 2014 + i);

type Item = { w: string; from: string[]; to: string[] };

// One side of a lead card: the words a flip left, or the words it joined.
function Side({ role, label, ws }: { role: "left" | "joined"; label: string; ws: string[] }) {
  return (
    <div>
      <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-foreground/45 mb-1.5">
        <span className="w-2 h-2 rounded-full" style={{ background: ROLE_INK[role] }} />
        {label}
      </div>
      {ws.map((w) => (
        <div key={w} className={role === "left" ? "text-foreground/55" : "text-foreground/90"}>
          {w}
        </div>
      ))}
    </div>
  );
}

export default function LandingPage() {
  const [tab, setTab] = useState<Tag>("world");
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const active = TABS.find((t) => t.id === tab)!;
  const years = feed.years
    .map((y) => ({
      y,
      items: (tab === "new"
        ? y.arrivals.map((a) => ({ w: a.w, from: [] as string[], to: a.to }))
        : y.words.filter((w) => w.t === tab)) as Item[],
    }))
    .filter((d) => d.items.length > 0);

  return (
    <main className="flex-1">
      {/* hero */}
      <section className="relative min-h-[100svh] flex flex-col items-center justify-center px-5 sm:px-6 pt-24 pb-12 text-center">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="aurora aurora-a" style={{ top: "-12%", left: "8%", width: "min(46vw,520px)", aspectRatio: "1", background: "radial-gradient(circle, rgba(244,184,96,0.20), transparent 70%)" }} />
          <div className="aurora aurora-b" style={{ top: "2%", right: "0%", width: "min(50vw,560px)", aspectRatio: "1", background: "radial-gradient(circle, rgba(139,108,255,0.20), transparent 70%)" }} />
          <div className="aurora aurora-c" style={{ bottom: "-24%", left: "32%", width: "min(54vw,620px)", aspectRatio: "1.3", background: "radial-gradient(circle, rgba(93,213,232,0.12), transparent 70%)" }} />
        </div>

        <motion.div variants={HERO_CONTAINER} initial="hidden" animate="show" className="relative w-full max-w-6xl">
          <motion.div variants={HERO_ITEM} className="flex justify-center mb-6">
            <span className="kicker">
              <span className="kicker-dot" />
              52,788 words · 2014 → 2025
            </span>
          </motion.div>
          <h1 className="font-display text-[clamp(44px,8.2vw,124px)] leading-[0.92] tracking-[-0.02em]">
            <motion.span variants={HERO_ITEM} className="block">
              English changes
            </motion.span>
            <motion.em variants={HERO_ITEM} className="block text-shimmer pb-2">
              while you&apos;re looking away.
            </motion.em>
          </h1>
          <motion.p variants={HERO_ITEM} className="text-foreground/65 text-base sm:text-xl mt-6 max-w-2xl mx-auto leading-relaxed">
            Twelve years of the web, read one year at a time. Pick a word and see the company it kept, the company it
            keeps now, and the year it switched.
          </motion.p>
          <motion.div variants={HERO_ITEM} className="mt-8 max-w-xl lg:max-w-2xl mx-auto relative z-20">
            <WordSearch />
          </motion.div>
          <motion.p variants={HERO_ITEM} className="mt-5 font-mono text-xs sm:text-[13px] text-foreground/55">
            “alexa” stopped being a name in 2017.{" "}
            <Link href="/names" className="text-accent hover:underline underline-offset-4 whitespace-nowrap">
              Is yours still one? →
            </Link>
          </motion.p>
          <motion.div variants={HERO_ITEM} className="mt-10 sm:mt-12">
            <FlipShowcase />
          </motion.div>
        </motion.div>
      </section>

      {/* the feed */}
      <section className="page py-20 sm:py-28">
        <div className="hairline mb-14 sm:mb-20" />
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] gap-x-16 gap-y-5 lg:items-end">
          <h2 className="font-display text-[clamp(44px,8vw,128px)] leading-[0.95] tracking-[-0.015em]">
            What flipped, <em className="text-gold-violet">and when.</em>
          </h2>
          <p className="text-foreground/65 text-base sm:text-lg leading-relaxed lg:pb-3">
            Nobody chose these. Every word was scored on one question: did it mean one thing for a run of years, then
            another? These scored highest, grouped by the year of the change.{" "}
            <Link href="/findings" className="text-accent hover:underline underline-offset-4 whitespace-nowrap">
              What they did together →
            </Link>
          </p>
        </div>

        <div className="mt-10 sm:mt-14 flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={`px-4 sm:px-5 py-2 sm:py-2.5 rounded-full border font-mono text-xs sm:text-[13px] uppercase tracking-wider transition-colors ${
                tab === t.id
                  ? "border-accent/60 bg-accent/10 text-foreground"
                  : "border-white/10 text-muted hover:text-foreground hover:border-white/25"
              }`}
            >
              {t.label} <span className="text-foreground/40 tabular-nums">{COUNTS[t.id]}</span>
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm sm:text-base text-foreground/55 max-w-2xl min-h-[2.75rem]">{active.note}</p>

        {/* jump to a year */}
        <nav aria-label="Jump to a year" className="mt-6 flex flex-wrap items-center gap-x-1 gap-y-1 font-mono text-xs tabular-nums">
          <span className="text-foreground/40 uppercase tracking-[0.18em] text-[10px] mr-2">jump to</span>
          {years.map(({ y }) => (
            <a key={y.year} href={`#y${y.year}`} className="px-2 py-1 rounded-md text-foreground/60 hover:text-accent hover:bg-white/[0.04] transition-colors">
              {y.year}
            </a>
          ))}
        </nav>

        <div className="mt-10">
          {years.map(({ y, items }) => {
            const [lead, ...rest] = items;
            const isOpen = !!open[y.year];
            return (
              <div
                key={y.year}
                id={`y${y.year}`}
                className="scroll-mt-20 grid lg:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)] gap-x-10 gap-y-5 py-10 sm:py-14 border-t border-white/[0.07]"
              >
                <div className="flex lg:block items-baseline justify-between gap-4 lg:sticky lg:top-24 lg:self-start">
                  <div className="font-display text-7xl sm:text-8xl xl:text-[124px] leading-[0.85] text-foreground/30 tabular-nums tracking-[-0.02em]">
                    {y.year}
                  </div>
                  <div className="lg:mt-4 font-mono text-[11px] uppercase tracking-[0.18em] text-foreground/45">
                    {items.length} {tab === "new" ? (items.length === 1 ? "arrival" : "arrivals") : items.length === 1 ? "word" : "words"}
                  </div>
                </div>
                <div>
                  {/* the year's lead: the highest-scoring word gets the room */}
                  <Link
                    href={`/w/${encodeURIComponent(lead.w)}`}
                    className="group panel block p-6 sm:px-8 sm:py-7 xl:px-10 xl:py-8 hover:border-accent/40 transition-colors"
                  >
                    <div className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-accent">
                      {tab === "new" ? `arrived in ${y.year}` : `sharpest turn of ${y.year}`}
                    </div>
                    <div className="mt-4 grid md:grid-cols-[minmax(0,1fr)_auto] gap-x-12 gap-y-6 md:items-end">
                      <div
                        className="font-display leading-[0.9] tracking-[-0.02em] break-words min-w-0 group-hover:text-accent transition-colors"
                        style={{ fontSize: `clamp(${lead.w.length <= 8 ? 64 : 44}px, ${Math.min(9, 80 / lead.w.length).toFixed(2)}vw, 128px)` }}
                      >
                        {lead.w}
                      </div>
                      <div className="flex items-start gap-5 sm:gap-8 font-mono text-[13px] sm:text-[15px] leading-relaxed md:pb-2">
                        {lead.from.length > 0 && (
                          <>
                            <Side role="left" label="before" ws={lead.from.slice(0, 3)} />
                            <span aria-hidden className="mt-7 text-foreground/30">→</span>
                          </>
                        )}
                        <Side role="joined" label={lead.from.length ? "after" : "arrived beside"} ws={lead.to.slice(0, 3)} />
                      </div>
                    </div>
                    {/* the twelve years, coloured by which side of the turn they fall on */}
                    {lead.from.length > 0 && (
                      <div aria-hidden className="mt-7 flex items-center gap-1">
                        {ALL_YEARS.map((yr) => (
                          <span key={yr} className="h-[3px] flex-1 rounded-full" style={{ background: yr >= y.year ? ROLE_INK.joined : ROLE_INK.left, opacity: yr >= y.year ? 0.9 : 0.55 }} />
                        ))}
                      </div>
                    )}
                  </Link>

                  {rest.length > 0 && (
                    <div className="mt-8 sm:mt-10 grid sm:grid-cols-2 xl:grid-cols-3 gap-x-10 gap-y-7">
                      {rest.map((w, i) => (
                        <Link
                          key={w.w}
                          href={`/w/${encodeURIComponent(w.w)}`}
                          className={`group ${isOpen ? "block" : i >= 6 ? "hidden" : i >= 4 ? "hidden sm:block" : "block"}`}
                        >
                          <div className="font-display text-3xl sm:text-4xl leading-tight group-hover:text-accent transition-colors">
                            {w.w}
                            <span className="inline-block ml-2 text-base text-accent opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all">
                              →
                            </span>
                          </div>
                          <div className="mt-1.5 font-mono text-xs sm:text-[13px] leading-relaxed text-foreground/55">
                            {w.from.length > 0 && (
                              <>
                                <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: ROLE_INK.left }} />
                                {w.from.slice(0, 2).join(", ")}
                                <span className="mx-1.5 text-foreground/30">→</span>
                              </>
                            )}
                            <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: ROLE_INK.joined }} />
                            <span className="text-foreground/80">{w.to.slice(0, w.from.length ? 2 : 3).join(", ")}</span>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                  {!isOpen && rest.length > 4 && (
                    <button
                      onClick={() => setOpen((o) => ({ ...o, [y.year]: true }))}
                      className={`mt-8 px-4 py-2 rounded-full border border-white/10 font-mono text-[11px] uppercase tracking-[0.18em] text-foreground/60 hover:text-accent hover:border-accent/40 transition-colors ${rest.length > 6 ? "" : "sm:hidden"}`}
                    >
                      + all {items.length} from {y.year}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* method, with its limits */}
      <section className="page pb-24 sm:pb-32">
        <div className="hairline mb-14 sm:mb-20" />
        <div className="grid md:grid-cols-3 gap-10 md:gap-14">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">how it works</div>
            <p className="text-foreground/70 sm:text-lg leading-relaxed">
              One Word2Vec model per year, each trained on about a billion words of Common Crawl. All twelve share one
              frozen reference space, so a word’s position in 2014 can be compared directly with its position in 2025.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">what it can’t see</div>
            <p className="text-foreground/70 sm:text-lg leading-relaxed">
              A word had to appear in 11 of the 12 years to be included, so late arrivals are missing. Rare words are
              noisy: at two uses per million, a position wobbles by half its range from sampling alone. Each word page
              says how much to trust it.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">more ways in</div>
            <div className="flex flex-col items-start gap-3">
              <Link href="/space" className="font-display text-3xl sm:text-4xl hover:text-accent transition-colors">
                The whole map →
              </Link>
              <Link href="/arith" className="font-display text-3xl sm:text-4xl hover:text-accent transition-colors">
                Word arithmetic →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
