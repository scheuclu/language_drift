"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { buildJourney, noiseFloor, ROLE_INK, type Journey } from "@/lib/journey";
import feed from "@/lib/feed.json";
import { WordSearch } from "@/components/WordSearch";
import { Constellation } from "./Constellation";
import { Currents } from "./Currents";
import { Fingerprint } from "./Fingerprint";

const PLAY_MS = 950;

function list(ws: string[]): string {
  if (ws.length <= 1) return ws.join("");
  return `${ws.slice(0, -1).join(", ")} and ${ws[ws.length - 1]}`;
}

function fmtCount(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k`;
  return String(n);
}

function W({ ws, role }: { ws: string[]; role: "left" | "joined" | "stayed" }) {
  return (
    <span style={{ borderBottom: `2px solid ${ROLE_INK[role]}` }} className="text-foreground">
      {list(ws)}
    </span>
  );
}

function Verdict({ j }: { j: Journey }) {
  const names = (role: "left" | "joined" | "stayed", n = 3) =>
    j.landmarks.filter((l) => l.role === role).slice(0, n).map((l) => l.w);
  const left = names("left");
  const joined = names("joined");
  if (j.kind === "flip" && left.length && joined.length)
    return (
      <>
        In {j.years[j.split]} it broke from <W ws={left} role="left" /> and settled beside{" "}
        <W ws={joined} role="joined" />.
      </>
    );
  if (j.kind !== "steady" && (left.length || joined.length))
    return (
      <>
        It {j.kind === "flip" ? `shifted in ${j.years[j.split]}` : "drifted across the decade"}
        {left.length > 0 && (
          <>
            , away from <W ws={left} role="left" />
          </>
        )}
        {joined.length > 0 && (
          <>
            {left.length ? " and" : ","} toward <W ws={joined} role="joined" />
          </>
        )}
        .
      </>
    );
  if (j.arrived)
    return (
      <>
        It arrived beside <W ws={names("stayed", 4)} role="stayed" /> and has stayed there.
      </>
    );
  return (
    <>
      It held its ground. The company it keeps in {j.years[j.years.length - 1]} is the company it kept in{" "}
      {j.years[0]}: <W ws={names("stayed", 4)} role="stayed" />.
    </>
  );
}

function Frequency({ j, yearIndex, onYear }: { j: Journey; yearIndex: number; onYear: (i: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...j.counts, 1);
  const f = hover ?? yearIndex;
  return (
    <div>
      <div className="flex items-end gap-[3px] h-28" onMouseLeave={() => setHover(null)}>
        {j.counts.map((c, i) => (
          <button
            key={i}
            aria-label={`${j.years[i]}: ${c} uses`}
            onMouseEnter={() => setHover(i)}
            onClick={() => onYear(i)}
            className="flex-1 h-full flex items-end"
          >
            <span
              className="block w-full rounded-t-[4px] transition-colors"
              style={{
                height: `${Math.max(2, (c / max) * 100)}%`,
                background: i === f ? "#f4b860" : "rgba(244,184,96,0.32)",
              }}
            />
          </button>
        ))}
      </div>
      <div className="flex justify-between mt-1.5 font-mono text-[10px] text-muted">
        <span>{j.years[0]}</span>
        <span>{j.years[j.years.length - 1]}</span>
      </div>
      <div className="mt-2 font-mono text-[11px] text-foreground/70">
        {j.years[f]} · {fmtCount(j.counts[f])} uses · {j.pm[f] < 10 ? j.pm[f].toFixed(1) : Math.round(j.pm[f])} per million words
      </div>
    </div>
  );
}

export function JourneyView({ word }: { word: string }) {
  const [state, setState] = useState<{ word: string; j: Journey | null } | null>(null);
  const [yearIndex, setYearIndex] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let live = true;
    buildJourney(word).then((j) => {
      if (!live) return;
      setState({ word, j });
      setYearIndex(0);
      setPlaying(!!j);
    });
    return () => {
      live = false;
    };
  }, [word]);

  const j = state && state.word === word ? state.j : undefined;
  const ny = j?.years.length ?? 12;

  useEffect(() => {
    if (!playing) return;
    const t = window.setTimeout(() => {
      if (yearIndex + 1 >= ny) setPlaying(false);
      else setYearIndex(yearIndex + 1);
    }, PLAY_MS);
    return () => window.clearTimeout(t);
  }, [playing, yearIndex, ny]);

  const more = useMemo(() => {
    const all = feed.years.flatMap((y) => y.words.filter((w) => w.t !== "spam").slice(0, 5).map((w) => w.w));
    return all.filter((w) => w !== word).sort((a, b) => ((a + word).length % 7) - ((b + word).length % 7)).slice(0, 10);
  }, [word]);

  if (j === undefined)
    return (
      <main className="flex-1 grid place-items-center pt-24">
        <div className="text-center">
          <div className="font-display text-6xl sm:text-8xl text-foreground/25 animate-pulse">{word}</div>
          <div className="mt-6 font-mono text-[11px] uppercase tracking-[0.22em] text-muted">tracing twelve years…</div>
        </div>
      </main>
    );

  if (j === null)
    return (
      <main className="flex-1 grid place-items-center pt-24 px-6">
        <div className="text-center max-w-md">
          <div className="font-display text-5xl sm:text-7xl text-foreground/40 line-through decoration-1">{word}</div>
          <p className="mt-6 text-foreground/70">
            Not in the vocabulary. A word had to appear in at least 11 of the 12 years to be included, which leaves out
            late arrivals.
          </p>
          <div className="mt-8">
            <WordSearch autoFocus placeholder="try another word" />
          </div>
        </div>
      </main>
    );

  const span = Math.min(3, Math.max(1, Math.floor(ny / 2)));
  const first = j.counts.slice(0, span).reduce((a, b) => a + b, 0) / span;
  const last = j.counts.slice(-span).reduce((a, b) => a + b, 0) / span;
  const ratio = last / Math.max(first, 1);
  const kicker = j.arrived
    ? `arrived in ${j.arrived}`
    : j.faded
      ? `faded after ${j.faded}`
      : j.kind === "flip"
        ? `flipped in ${j.years[j.split]}`
        : j.kind === "drift"
          ? "drifted slowly"
          : "held still";
  const atEnd = yearIndex >= ny - 1;
  const meanPm = j.pm.reduce((a, b) => a + b, 0) / ny;

  return (
    <main className="flex-1 pt-20 sm:pt-24 pb-24">
      <div className="max-w-6xl mx-auto px-5 sm:px-8">
        <div className="flex items-center justify-between gap-4 mb-10 sm:mb-14">
          <Link href="/" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted hover:text-foreground transition-colors shrink-0">
            ← all words
          </Link>
          <div className="w-full max-w-[260px]">
            <WordSearch size="sm" placeholder="another word" />
          </div>
        </div>

        {/* verdict */}
        <motion.header key={j.word} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
          <span className="kicker">
            <span className="kicker-dot" />
            {kicker}
          </span>
          <h1 className="font-display text-[clamp(64px,13vw,168px)] leading-[0.9] tracking-[-0.02em] mt-5 break-words">
            {j.word}
          </h1>
          <p className="mt-6 text-lg sm:text-2xl leading-relaxed text-foreground/70 max-w-3xl">
            {j.arrived && <>It was barely in use before {j.arrived}. </>}
            {j.faded && <>It all but vanished after {j.faded}. </>}
            <Verdict j={j} />
          </p>
          <div className="mt-6 flex flex-wrap gap-x-8 gap-y-2 font-mono text-xs text-foreground/60">
            <span>
              <span className="text-foreground">
                {ratio >= 1.5 ? `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}× more common` : ratio <= 0.67 ? `${(1 / ratio).toFixed(1)}× rarer` : "about as common"}
              </span>{" "}
              than in {span > 1 ? `${j.years[0]}–${String(j.years[span - 1]).slice(2)}` : j.years[0]}
            </span>
            <span>
              <span className="text-foreground">{fmtCount(j.counts[ny - 1])}</span> uses in {j.years[ny - 1]}
            </span>
          </div>
        </motion.header>

        {/* the path */}
        <section className="mt-10 sm:mt-14 rounded-3xl border border-white/[0.07] bg-black/30 px-4 sm:px-8 pt-6 pb-5">
          <Constellation journey={j} yearIndex={yearIndex} />
          <div className="mt-4 flex items-center gap-3 sm:gap-4">
            <button
              onClick={() => {
                if (atEnd) setYearIndex(0);
                setPlaying(atEnd ? true : !playing);
              }}
              className="font-mono text-xs uppercase tracking-wider text-foreground/80 hover:text-accent transition-colors w-14 text-left shrink-0"
            >
              {atEnd ? "replay" : playing ? "pause" : "play"}
            </button>
            <input
              type="range"
              min={0}
              max={ny - 1}
              step={1}
              value={yearIndex}
              aria-label="Year"
              onChange={(e) => {
                setPlaying(false);
                setYearIndex(parseInt(e.target.value, 10));
              }}
              className="flex-1 year-slider"
            />
            <AnimatePresence mode="popLayout">
              <motion.span
                key={yearIndex}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="font-display text-3xl tabular-nums w-16 text-right shrink-0"
              >
                {j.years[yearIndex]}
              </motion.span>
            </AnimatePresence>
          </div>
          <p className="mt-3 font-mono text-[11px] text-muted leading-relaxed">
            The neighbours stay put; the word moves. Lines connect it to the three words it sat closest to that year.
            {j.rare.some(Boolean) && " Hollow dots are years when it was too rare to place reliably."}
          </p>
        </section>

        {/* the company it kept */}
        <section className="mt-16 sm:mt-24">
          <h2 className="font-display text-3xl sm:text-5xl">The company it kept</h2>
          <p className="mt-3 text-foreground/60 max-w-2xl">
            {j.kind === "steady"
              ? "How close it sat to its nearest neighbours each year. Flat lines mean nothing changed."
              : "How close it sat to each neighbour, year by year. Where the lines cross is where the meaning changed hands."}
          </p>
          <div className="mt-8">
            <Currents journey={j} yearIndex={yearIndex} onYear={(i) => { setPlaying(false); setYearIndex(i); }} />
          </div>
        </section>

        {/* evidence */}
        <section className="mt-16 sm:mt-24 grid md:grid-cols-2 gap-12 md:gap-16">
          <div>
            <h3 className="font-display text-2xl sm:text-3xl">Its fingerprint</h3>
            <p className="mt-2 mb-6 text-sm text-foreground/60 max-w-sm">
              Each square compares the word with itself in two different years. One even field means one meaning. Two
              bright blocks mean two, and the seam between them is the year it changed.
            </p>
            <Fingerprint journey={j} yearIndex={yearIndex} />
          </div>
          <div>
            <h3 className="font-display text-2xl sm:text-3xl">How often it was used</h3>
            <p className="mt-2 mb-6 text-sm text-foreground/60 max-w-sm">
              Uses per year in roughly a billion words of web text.
            </p>
            <Frequency j={j} yearIndex={yearIndex} onYear={(i) => { setPlaying(false); setYearIndex(i); }} />
            <p className="mt-6 text-sm text-foreground/60 max-w-sm leading-relaxed">
              {j.faint ? (
                <>
                  <span className="text-foreground">Read this one as a sketch.</span> At about{" "}
                  {meanPm < 1 ? meanPm.toFixed(1) : Math.round(meanPm)} uses per million words, a word’s position
                  wobbles by {noiseFloor(meanPm).toFixed(2)} from one year to the next through sampling alone.
                </>
              ) : (
                <>
                  At this frequency a word’s position wobbles by about {noiseFloor(meanPm).toFixed(2)} a year through
                  sampling alone, so movements larger than that are real.
                </>
              )}
            </p>
          </div>
        </section>

        {/* onward */}
        <section className="mt-16 sm:mt-24">
          <div className="hairline mb-10" />
          <h3 className="font-mono text-[11px] uppercase tracking-[0.22em] text-accent mb-5">keep following</h3>
          <div className="flex flex-wrap gap-2">
            {[...j.landmarks.filter((l) => l.role !== "stayed").map((l) => l.w), ...more].slice(0, 18).map((w) => (
              <Link
                key={w}
                href={`/w/${encodeURIComponent(w)}`}
                className="px-3.5 py-1.5 rounded-full border border-white/10 font-display text-xl text-foreground/75 hover:text-foreground hover:border-accent/50 transition-colors"
              >
                {w}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
