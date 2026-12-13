"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import insights from "@/lib/insights.json";
import reel from "@/lib/reel.json";
import type { Card, Head } from "@/lib/reel";
import { WordSearch } from "@/components/WordSearch";
import { BLUE, GOLD, PINK, fmt } from "@/components/findings/story/util";

type Flip = { w: string; year: number; from: string[]; to: string[]; pm: number[] };
const FLIPS = reel.flips as unknown as Record<string, Flip>;
const YEARS = reel.years;
const LAST = YEARS.length - 1;
const EASE = [0.2, 0.8, 0.2, 1] as const;

/** Counts 0 → n in steps over `ms`, starting after `delay`. Rests on n when `still`. */
function useSteps(n: number, ms: number, delay: number, still: boolean) {
  const [k, setK] = useState(0);
  useEffect(() => {
    if (still || n <= 0) return;
    let id = 0;
    const start = window.setTimeout(() => {
      id = window.setInterval(() => setK((v) => (v >= n ? v : v + 1)), ms / n);
    }, delay);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(id);
    };
  }, [n, ms, delay, still]);
  return still ? n : Math.min(k, n);
}

/** A number easing from a to b. */
function useTween(a: number, b: number, ms: number, delay: number, still: boolean) {
  const [v, setV] = useState(a);
  useEffect(() => {
    if (still) return;
    let raf = 0;
    const t0 = performance.now() + delay;
    const tick = (now: number) => {
      const p = Math.max(0, Math.min(1, (now - t0) / ms));
      setV(a + (b - a) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [a, b, ms, delay, still]);
  return still ? b : v;
}

function Headline({ head, small }: { head: Head; small?: boolean }) {
  return (
    <h1
      className={`font-display leading-[0.98] tracking-[-0.015em] ${
        small ? "text-[clamp(32px,9vw,56px)]" : "text-[clamp(38px,11vw,72px)]"
      }`}
    >
      {head[0]} <em className="text-gold-violet">{head[1]}</em>
    </h1>
  );
}

const Dot = ({ color }: { color: string }) => (
  <span className="inline-block w-2 h-2 rounded-full mr-2 align-middle shrink-0" style={{ background: color }} />
);

/** The twelve years as segments: pink before the turn, blue from it, lit up to year index `y`. */
function YearBar({ y, k }: { y: number; k: number }) {
  return (
    <div aria-hidden className="flex items-center gap-1">
      {YEARS.map((yr, i) => (
        <span
          key={yr}
          className="h-[3px] flex-1 rounded-full transition-opacity duration-200"
          style={{ background: i >= k ? BLUE : PINK, opacity: i <= y ? 0.95 : 0.18 }}
        />
      ))}
    </div>
  );
}

const wordSize = (w: string) => `clamp(40px, ${Math.min(17, 112 / w.length).toFixed(1)}vw, 104px)`;

// Places around the word, in percent of the arena.
const NEAR = [[50, 23], [23, 77], [77, 77]];
const FAR = [[17, 4], [15, 97], [85, 97]];
const OFF = [[84, -10], [-25, 60], [125, 60]];

/** One word; its old company drifts off and its new company arrives in the turn year. */
function FlipCard({ f, head, still, doubled }: { f: Flip; head: Head; still: boolean; doubled?: boolean }) {
  const k = YEARS.indexOf(f.year);
  const y = useSteps(k, 1300, 700, still);
  const after = y >= k;
  const move = { duration: still ? 0 : 1, ease: EASE };
  return (
    <div className="w-full">
      <Headline head={head} />
      <div className="mt-5 flex items-baseline gap-3">
        <span className="font-mono text-3xl sm:text-4xl tabular-nums" style={{ color: after ? BLUE : PINK }}>
          {YEARS[y]}
        </span>
        <div className="flex-1">
          <YearBar y={y} k={k} />
        </div>
      </div>
      <div className="relative w-full mt-3" style={{ height: "min(86vw, 42svh, 440px)" }}>
        <motion.div
          aria-hidden
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[70%] aspect-square rounded-full blur-3xl"
          initial={false}
          animate={{ backgroundColor: after ? "rgba(61,158,224,0.20)" : "rgba(226,90,140,0.18)" }}
          transition={move}
        />
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-display leading-none whitespace-nowrap"
          style={{ fontSize: wordSize(f.w) }}
        >
          {f.w}
        </div>
        {f.from.map((w, i) => (
          <motion.span
            key={w}
            className="absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[19px] sm:text-2xl whitespace-nowrap"
            style={{ color: PINK }}
            initial={false}
            animate={{
              left: `${(after ? FAR : NEAR)[i][0]}%`,
              top: `${(after ? FAR : NEAR)[i][1]}%`,
              opacity: after ? 0.75 : 1,
              scale: after ? 0.74 : 1,
            }}
            transition={{ ...move, delay: still ? 0 : i * 0.08 }}
          >
            {w}
          </motion.span>
        ))}
        {f.to.map((w, i) => (
          <motion.span
            key={w}
            className="absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[19px] sm:text-2xl whitespace-nowrap"
            style={{ color: BLUE }}
            initial={false}
            animate={{
              left: `${(after ? NEAR : OFF)[i][0]}%`,
              top: `${(after ? NEAR : OFF)[i][1]}%`,
              opacity: after ? 1 : 0,
            }}
            transition={{ ...move, delay: still ? 0 : 0.15 + i * 0.1 }}
          >
            {w}
          </motion.span>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[11px] sm:text-sm uppercase tracking-[0.14em] text-foreground/65">
        <span>
          <Dot color={PINK} />
          closest before {f.year}
        </span>
        <span>
          <Dot color={BLUE} />
          closest since
        </span>
      </div>
      {doubled && (
        <p className="mt-3 text-[15px] sm:text-lg text-foreground/75">
          And {(f.pm[LAST] / f.pm[k - 1]).toFixed(1)}× as common: {fmt(f.pm[k - 1])} → {fmt(f.pm[LAST])} uses per million words.
        </p>
      )}
    </div>
  );
}

function Company({ f, show, still, delay }: { f: Flip; show: boolean; still: boolean; delay: number }) {
  return (
    <div className="font-mono text-sm sm:text-lg leading-relaxed">
      <div className="text-foreground/60">
        <Dot color={PINK} />
        {f.from.join(" · ")}
      </div>
      <motion.div
        className="text-foreground"
        initial={false}
        animate={{ opacity: show ? 1 : 0, x: show ? 0 : -14 }}
        transition={{ duration: still ? 0 : 0.6, ease: EASE, delay: still ? 0 : delay }}
      >
        <Dot color={BLUE} />
        {f.to.join(" · ")}
      </motion.div>
    </div>
  );
}

/** A word whose use jumped in its turn year: the yearly line draws, the count ticks. */
function SpikeCard({ f, head, still }: { f: Flip; head: Head; still: boolean }) {
  const k = YEARS.indexOf(f.year);
  const ratio = f.pm[k] / f.pm[k - 1];
  const x = useTween(1, ratio, 1100, 1300, still);
  const y = useSteps(1, 1, 1300, still); // 0 until the line reaches the turn
  const W = 320;
  const H = 170;
  const top = Math.max(...f.pm);
  const px = (i: number) => 6 + (i / LAST) * (W - 12);
  const py = (v: number) => H - 22 - (v / top) * (H - 36);
  const d = f.pm.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join(" ");
  return (
    <div className="w-full">
      <Headline head={head} />
      <div className="mt-5 flex items-baseline gap-3">
        <span className="font-display text-gold-violet leading-none text-[clamp(64px,20vw,120px)] tabular-nums">
          {x.toFixed(0)}×
        </span>
        <span className="text-foreground/75 text-base sm:text-lg leading-snug">
          as common in {f.year}
          <br />
          as in {f.year - 1}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full block" style={{ maxHeight: "34svh" }} preserveAspectRatio="xMinYMid meet" role="img" aria-label={`${f.w}: ${fmt(f.pm[k - 1])} uses per million words in ${f.year - 1}, ${fmt(f.pm[k])} in ${f.year}`}>
        <line x1={6} x2={W - 6} y1={py(0)} y2={py(0)} stroke="rgba(232,230,224,0.16)" />
        <line x1={px(k)} x2={px(k)} y1={8} y2={py(0)} stroke="rgba(232,230,224,0.28)" strokeDasharray="2 3" />
        <motion.path
          d={d}
          fill="none"
          stroke={GOLD}
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          initial={still ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: still ? 0 : 2.2, ease: "easeInOut", delay: still ? 0 : 0.5 }}
        />
        <text x={6} y={H - 5} className="fill-foreground/50 font-mono" fontSize={10}>
          {YEARS[0]}
        </text>
        <text x={px(k)} y={H - 5} textAnchor="middle" className="fill-foreground/85 font-mono" fontSize={10}>
          {f.year}
        </text>
        <text x={W - 6} y={H - 5} textAnchor="end" className="fill-foreground/50 font-mono" fontSize={10}>
          {YEARS[LAST]}
        </text>
        <text x={px(k - 1) - 4} y={py(f.pm[k - 1]) - 7} textAnchor="end" className="fill-foreground/60 font-mono" fontSize={10}>
          {fmt(f.pm[k - 1])} per million
        </text>
      </svg>
      <div className="mt-4">
        <Company f={f} show={y >= 1} still={still} delay={0.2} />
      </div>
    </div>
  );
}

/** Three words taken by the same subject, one row each. */
function TrioCard({ fs, head, still }: { fs: Flip[]; head: Head; still: boolean }) {
  const n = useSteps(fs.length, 2400, 900, still);
  return (
    <div className="w-full">
      <Headline head={head} />
      <div className="mt-6 sm:mt-8 space-y-5 sm:space-y-7">
        {fs.map((f, i) => (
          <div key={f.w}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-display text-[clamp(44px,12.5vw,68px)] leading-none">{f.w}</span>
              <span className="font-mono text-xs sm:text-sm tabular-nums text-foreground/55">since {f.year}</span>
            </div>
            <div className="mt-2">
              <Company f={f} show={n > i} still={still} delay={0} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One word whose use multiplied while its meaning stayed. */
function CountCard({ word, head, still }: { word: string; head: Head; still: boolean }) {
  const m = insights.machine;
  const it = [...m.words, ...m.rest].find((x) => x.w === word)!;
  const b = insights.years.indexOf(m.base);
  const v = useTween(it.pm[b], it.pm[LAST], 1500, 1500, still);
  const top = Math.max(...it.pm);
  return (
    <div className="w-full">
      <div className="font-display leading-none" style={{ fontSize: wordSize(word) }}>
        {word}
      </div>
      <div className="mt-4">
        <Headline head={head} small />
      </div>
      <div className="mt-7 flex items-end gap-1.5 h-[min(30svh,230px)]" role="img" aria-label={`${word}: ${fmt(it.pm[b])} uses per million words in ${m.base}, ${fmt(it.pm[LAST])} in ${YEARS[LAST]}`}>
        {it.pm.map((p, i) => (
          <motion.span
            key={i}
            className="flex-1 rounded-t-sm origin-bottom"
            style={{ height: `${(p / top) * 100}%`, background: i > b ? GOLD : "rgba(232,230,224,0.3)" }}
            initial={still ? false : { scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: still ? 0 : 0.45, ease: EASE, delay: still ? 0 : 0.4 + i * 0.13 }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[10px] sm:text-xs text-foreground/50 tabular-nums">
        <span>{YEARS[0]}</span>
        <span>{YEARS[LAST]}</span>
      </div>
      <p className="mt-5 text-foreground/80 text-lg sm:text-xl">
        <span className="font-mono tabular-nums text-foreground/60">{fmt(it.pm[b])}</span>
        <span className="mx-2 text-foreground/40">→</span>
        <span className="font-mono tabular-nums text-2xl sm:text-3xl" style={{ color: GOLD }}>
          {v.toFixed(1)}
        </span>{" "}
        uses per million words, {m.base} to {YEARS[LAST]}.
      </p>
    </div>
  );
}

/** The breather: one number. */
function NumberCard({ still }: { still: boolean }) {
  const m = insights.machine;
  const b = insights.years.indexOf(m.base);
  const times = m.sum[LAST] / m.sum[b];
  const v = useTween(1, times, 1600, 500, still);
  const shown = m.words.slice(0, 14);
  return (
    <div className="w-full text-center">
      <div className="font-mono text-xs sm:text-sm uppercase tracking-[0.2em] text-foreground/60">
        {m.n} words · {m.base} → {YEARS[LAST]}
      </div>
      <div className="font-display text-gold-violet leading-[0.9] text-[clamp(120px,40vw,260px)] tabular-nums">
        {v.toFixed(1)}×
      </div>
      <p className="mt-3 font-display text-[clamp(26px,7.4vw,44px)] leading-tight">
        Their meanings stayed. Their use multiplied.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-x-3 gap-y-1.5 font-mono text-[13px] sm:text-base text-foreground/70">
        {shown.map((x, i) => (
          <motion.span
            key={x.w}
            initial={still ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: still ? 0 : 0.4, delay: still ? 0 : 1.2 + i * 0.12 }}
          >
            {x.w}
          </motion.span>
        ))}
        <span className="text-foreground/45">+{m.n - shown.length} more</span>
      </div>
    </div>
  );
}

/** A word that kept its company: the years run past and nothing moves. */
function StillCard({ word, head, still }: { word: string; head: Head; still: boolean }) {
  const s = insights.stayed.find((x) => x.w === word)!;
  const kept = s.then.filter((w) => s.now.includes(w)).slice(0, 3);
  const y = useSteps(LAST, 2600, 600, still);
  return (
    <div className="w-full">
      <Headline head={head} />
      <div className="mt-5 flex items-baseline gap-3">
        <span className="font-mono text-3xl sm:text-4xl tabular-nums" style={{ color: GOLD }}>
          {YEARS[y]}
        </span>
        <div aria-hidden className="flex-1 flex items-center gap-1">
          {YEARS.map((yr, i) => (
            <span key={yr} className="h-[3px] flex-1 rounded-full transition-opacity duration-200" style={{ background: GOLD, opacity: i <= y ? 0.95 : 0.18 }} />
          ))}
        </div>
      </div>
      <div className="relative w-full mt-3" style={{ height: "min(86vw, 42svh, 440px)" }}>
        <div aria-hidden className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[70%] aspect-square rounded-full blur-3xl" style={{ background: "rgba(244,184,96,0.13)" }} />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-display leading-none whitespace-nowrap" style={{ fontSize: wordSize(word) }}>
          {word}
        </div>
        {kept.map((w, i) => (
          <span
            key={w}
            className="absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[19px] sm:text-2xl whitespace-nowrap text-foreground/90"
            style={{ left: `${NEAR[i][0]}%`, top: `${NEAR[i][1]}%` }}
          >
            {w}
          </span>
        ))}
      </div>
      <p className="mt-4 text-[15px] sm:text-lg text-foreground/75 leading-relaxed">
        Among its closest names in {YEARS[0]} and still in {YEARS[LAST]}. Across the whole web, the name outweighs {s.sense}.
      </p>
    </div>
  );
}

function TitleCard({ still }: { still: boolean }) {
  const y = useSteps(LAST, 2200, 500, still);
  return (
    <div className="w-full">
      <span className="kicker">
        <span className="kicker-dot" />
        worddrift · 2014 → 2025
      </span>
      <h1 className="mt-6 font-display text-[clamp(46px,13.5vw,104px)] leading-[0.92] tracking-[-0.02em]">
        Twelve years of English <em className="text-gold-violet">in sixty seconds.</em>
      </h1>
      <div className="mt-8 flex items-baseline gap-3">
        <span className="font-mono text-3xl sm:text-4xl tabular-nums" style={{ color: GOLD }}>
          {YEARS[y]}
        </span>
        <div aria-hidden className="flex-1 flex items-center gap-1">
          {YEARS.map((yr, i) => (
            <span key={yr} className="h-[3px] flex-1 rounded-full transition-opacity duration-200" style={{ background: GOLD, opacity: i <= y ? 0.95 : 0.18 }} />
          ))}
        </div>
      </div>
      <p className="mt-8 font-mono text-[11px] sm:text-xs uppercase tracking-[0.16em] text-foreground/55 leading-loose">
        <span className="sm:hidden">tap right to skip · left to go back · hold to pause</span>
        <span className="hidden sm:inline">← → to move · space to pause · or click</span>
      </p>
    </div>
  );
}

function EndCard({ onReplay }: { onReplay: () => void }) {
  return (
    <div className="w-full">
      <h1 className="font-display text-[clamp(44px,12.5vw,92px)] leading-[0.94] tracking-[-0.02em]">
        Now try <em className="text-gold-violet">your word.</em>
      </h1>
      <p className="mt-4 text-foreground/70 text-base sm:text-lg leading-relaxed">
        {reel.nWords.toLocaleString("en-US")} words, each followed from {YEARS[0]} to {YEARS[LAST]}.
      </p>
      <div className="mt-6 relative z-20">
        <WordSearch />
      </div>
      <div className="mt-9 flex flex-col items-start gap-4">
        <Link href="/findings/story" className="font-display text-2xl sm:text-3xl hover:text-accent transition-colors">
          What the words did together →
        </Link>
        <button
          type="button"
          onClick={onReplay}
          className="px-4 py-2.5 rounded-full border border-white/15 font-mono text-[11px] uppercase tracking-[0.18em] text-foreground/70 hover:text-accent hover:border-accent/40 transition-colors"
        >
          ↺ watch again
        </button>
      </div>
    </div>
  );
}

export function CardView({ card, still, onReplay }: { card: Card; still: boolean; onReplay: () => void }) {
  switch (card.kind) {
    case "title":
      return <TitleCard still={still} />;
    case "flip":
      return <FlipCard f={FLIPS[card.word]} head={card.head} still={still} doubled={card.doubled} />;
    case "spike":
      return <SpikeCard f={FLIPS[card.word]} head={card.head} still={still} />;
    case "trio":
      return <TrioCard fs={card.words.map((w) => FLIPS[w])} head={card.head} still={still} />;
    case "count":
      return <CountCard word={card.word} head={card.head} still={still} />;
    case "number":
      return <NumberCard still={still} />;
    case "still":
      return <StillCard word={card.word} head={card.head} still={still} />;
    case "end":
      return <EndCard onReplay={onReplay} />;
  }
}
