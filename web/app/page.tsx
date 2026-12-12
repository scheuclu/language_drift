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

type Tag = "world" | "new" | "prose" | "spam";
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
    note: "Words pulled into the register of machine-written prose: “a testament to”, “in conclusion”, “crucial”.",
  },
  {
    id: "spam",
    label: "the spam",
    note: "Not English changing but the web changing. Casino and pill pages grew until they owned words like “glory” and “spins”.",
  },
];

const COUNTS = Object.fromEntries(
  TABS.map((t) => [
    t.id,
    feed.years.reduce((n, y) => n + (t.id === "new" ? y.arrivals.length : y.words.filter((w) => w.t === t.id).length), 0),
  ]),
) as Record<Tag, number>;

export default function LandingPage() {
  const [tab, setTab] = useState<Tag>("world");
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const active = TABS.find((t) => t.id === tab)!;

  return (
    <main className="flex-1">
      {/* hero */}
      <section className="relative min-h-[100svh] flex flex-col items-center justify-center px-5 sm:px-6 pt-24 pb-14 text-center">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="aurora aurora-a" style={{ top: "-12%", left: "8%", width: "min(46vw,520px)", aspectRatio: "1", background: "radial-gradient(circle, rgba(244,184,96,0.20), transparent 70%)" }} />
          <div className="aurora aurora-b" style={{ top: "2%", right: "0%", width: "min(50vw,560px)", aspectRatio: "1", background: "radial-gradient(circle, rgba(139,108,255,0.20), transparent 70%)" }} />
          <div className="aurora aurora-c" style={{ bottom: "-24%", left: "32%", width: "min(54vw,620px)", aspectRatio: "1.3", background: "radial-gradient(circle, rgba(93,213,232,0.12), transparent 70%)" }} />
        </div>

        <motion.div variants={HERO_CONTAINER} initial="hidden" animate="show" className="relative w-full max-w-4xl">
          <motion.div variants={HERO_ITEM} className="flex justify-center mb-7">
            <span className="kicker">
              <span className="kicker-dot" />
              52,894 words · 2014 → 2025
            </span>
          </motion.div>
          <h1 className="font-display text-[clamp(44px,8vw,116px)] leading-[0.92] tracking-[-0.02em]">
            <motion.span variants={HERO_ITEM} className="block">
              English changes
            </motion.span>
            <motion.em variants={HERO_ITEM} className="block text-shimmer pb-2">
              while you&apos;re looking away.
            </motion.em>
          </h1>
          <motion.p variants={HERO_ITEM} className="text-foreground/65 text-base sm:text-xl mt-7 max-w-2xl mx-auto leading-relaxed">
            Twelve years of the web, read one year at a time. Pick a word and see the company it kept, the company it
            keeps now, and the year it switched.
          </motion.p>
          <motion.div variants={HERO_ITEM} className="mt-9 max-w-xl mx-auto relative z-20">
            <WordSearch />
          </motion.div>
          <motion.div variants={HERO_ITEM} className="mt-14 sm:mt-16">
            <FlipShowcase />
          </motion.div>
        </motion.div>
      </section>

      {/* the feed */}
      <section className="px-5 sm:px-8 py-20 sm:py-28 max-w-6xl mx-auto">
        <div className="hairline mb-14 sm:mb-20" />
        <h2 className="font-display text-[clamp(38px,6vw,84px)] leading-[1]">
          What flipped, <em className="text-gold-violet">and when.</em>
        </h2>
        <p className="mt-5 text-foreground/65 text-base sm:text-lg max-w-2xl leading-relaxed">
          Nobody chose these. Every word was scored on one question: did it mean one thing for a run of years, then
          another? These scored highest, grouped by the year of the change.
        </p>

        <div className="mt-9 flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={`px-4 py-2 rounded-full border font-mono text-xs uppercase tracking-wider transition-colors ${
                tab === t.id
                  ? "border-accent/60 bg-accent/10 text-foreground"
                  : "border-white/10 text-muted hover:text-foreground hover:border-white/25"
              }`}
            >
              {t.label} <span className="text-foreground/40 tabular-nums">{COUNTS[t.id]}</span>
            </button>
          ))}
        </div>
        <p className="mt-4 text-sm text-foreground/55 max-w-xl min-h-[2.75rem]">{active.note}</p>

        <div className="mt-8">
          {feed.years.map((y) => {
            const items: { w: string; from: string[]; to: string[] }[] =
              tab === "new"
                ? y.arrivals.map((a) => ({ w: a.w, from: [], to: a.to }))
                : y.words.filter((w) => w.t === tab);
            if (!items.length) return null;
            return (
              <div key={y.year} className="grid md:grid-cols-[170px_1fr] gap-x-8 gap-y-4 py-9 border-t border-white/[0.07]">
                <div className="font-display text-6xl sm:text-7xl leading-none text-foreground/25 tabular-nums md:sticky md:top-20 md:self-start">
                  {y.year}
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
                  {items.map((w, i) => (
                    <Link
                      key={w.w}
                      href={`/w/${encodeURIComponent(w.w)}`}
                      className={`group ${open[y.year] ? "block" : i >= 9 ? "hidden" : i >= 5 ? "hidden sm:block" : "block"}`}
                    >
                      <div className="font-display text-3xl leading-tight group-hover:text-accent transition-colors">
                        {w.w}
                        <span className="inline-block ml-2 text-base text-accent opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all">
                          →
                        </span>
                      </div>
                      <div className="mt-1.5 font-mono text-[11.5px] leading-relaxed text-foreground/55">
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
                  {!open[y.year] && items.length > 5 && (
                    <button
                      onClick={() => setOpen((o) => ({ ...o, [y.year]: true }))}
                      className={`self-end justify-self-start font-mono text-[11px] uppercase tracking-[0.18em] text-muted hover:text-accent transition-colors ${items.length > 9 ? "" : "sm:hidden"}`}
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
      <section className="px-5 sm:px-8 pb-24 sm:pb-32 max-w-6xl mx-auto">
        <div className="hairline mb-14 sm:mb-20" />
        <div className="grid md:grid-cols-3 gap-10 md:gap-14">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">how it works</div>
            <p className="text-foreground/70 leading-relaxed">
              One Word2Vec model per year, each trained on about a billion words of Common Crawl. All twelve share one
              frozen reference space, so a word’s position in 2014 can be compared directly with its position in 2025.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">what it can’t see</div>
            <p className="text-foreground/70 leading-relaxed">
              A word had to appear in 11 of the 12 years to be included, so late arrivals are missing. Rare words are
              noisy: at two uses per million, a position wobbles by half its range from sampling alone. Each word page
              says how much to trust it.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">more ways in</div>
            <div className="flex flex-col items-start gap-3">
              <Link href="/space" className="font-display text-2xl hover:text-accent transition-colors">
                The whole map →
              </Link>
              <Link href="/arith" className="font-display text-2xl hover:text-accent transition-colors">
                Word arithmetic →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
