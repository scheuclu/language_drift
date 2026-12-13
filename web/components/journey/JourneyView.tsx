"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { buildJourney, noiseFloor, ROLE_INK, type Journey } from "@/lib/journey";
import feed from "@/lib/feed.json";
import { pairHref } from "@/lib/pair";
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

// A section with its title in a left rail on wide screens, so the chart gets
// the room and the page gets a rhythm other than heading-paragraph-chart.
function Section({ n, name, title, lede, children }: { n: string; name: string; title: string; lede: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-20 sm:mt-28 lg:mt-36">
      <div className="eyebrow mb-8 sm:mb-10">
        <b>{n}</b>
        {name}
      </div>
      <div className="grid lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] gap-x-14 xl:gap-x-20 gap-y-8">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <h2 className="font-display text-4xl sm:text-5xl xl:text-6xl leading-[1.02]">{title}</h2>
          <p className="mt-4 text-foreground/65 leading-relaxed max-w-xl">{lede}</p>
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <div className="lg:border-l lg:border-white/10 lg:pl-6 lg:min-w-[13rem]">
      <div className="font-display text-4xl sm:text-5xl leading-none tabular-nums">{big}</div>
      <div className="mt-2 font-mono text-[11px] leading-snug text-foreground/60 max-w-[13rem]">{small}</div>
    </div>
  );
}

function Frequency({ j, yearIndex, onYear }: { j: Journey; yearIndex: number; onYear: (i: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...j.counts, 1);
  const f = hover ?? yearIndex;
  return (
    <div>
      <div className="flex items-end gap-[3px] sm:gap-1 h-36 md:h-56" onMouseLeave={() => setHover(null)}>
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
      // With reduced motion, skip the autoplay and show where the word ended up.
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setYearIndex(still && j ? j.years.length - 1 : 0);
      setPlaying(!!j && !still);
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

  const since = span > 1 ? `${j.years[0]}–${String(j.years[span - 1]).slice(2)}` : `${j.years[0]}`;
  const lastPm = j.pm[ny - 1];
  const neighbours = j.landmarks.filter((l) => l.role !== "stayed").map((l) => l.w);
  const setYear = (i: number) => {
    setPlaying(false);
    setYearIndex(i);
  };
  const transport = atEnd ? "replay" : playing ? "pause" : "play";

  return (
    <main className="flex-1 pt-20 sm:pt-24 pb-24 sm:pb-32">
      <div className="page">
        <div className="flex items-center justify-between gap-4 mb-10 sm:mb-16">
          <Link href="/" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted hover:text-foreground transition-colors shrink-0">
            ← all words
          </Link>
          <div className="w-full max-w-[280px]">
            <WordSearch size="sm" placeholder="another word" />
          </div>
        </div>

        {/* verdict */}
        <motion.header
          key={j.word}
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="grid lg:grid-cols-[minmax(0,1fr)_auto] gap-x-16 gap-y-10 lg:items-end"
        >
          <div className="min-w-0">
            <span className="kicker">
              <span className="kicker-dot" />
              {kicker}
            </span>
            <h1 className="font-display text-[clamp(72px,17vw,232px)] leading-[0.86] tracking-[-0.025em] mt-5 break-words">
              {j.word}
            </h1>
            <p className="mt-7 sm:mt-9 font-display text-[clamp(26px,3.3vw,46px)] leading-[1.18] text-foreground/70 max-w-[22em]">
              {j.arrived && <>It was barely in use before {j.arrived}. </>}
              {j.faded && <>It all but vanished after {j.faded}. </>}
              <Verdict j={j} />
            </p>
          </div>
          <div className="grid grid-cols-3 lg:grid-cols-1 gap-x-5 gap-y-7 lg:pb-2">
            <Stat
              big={ratio >= 1.5 ? `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}×` : ratio <= 0.67 ? `${(1 / ratio).toFixed(1)}×` : "≈ 1×"}
              small={ratio >= 1.5 ? `more common than in ${since}` : ratio <= 0.67 ? `rarer than in ${since}` : `about as common as in ${since}`}
            />
            <Stat big={fmtCount(j.counts[ny - 1])} small={`uses in ${j.years[ny - 1]}`} />
            <Stat big={lastPm < 10 ? lastPm.toFixed(1) : String(Math.round(lastPm))} small="per million words" />
          </div>
        </motion.header>

        {/* the path: the centrepiece */}
        <section className="stage mt-12 sm:mt-16 px-4 sm:px-8 lg:px-10 pt-5 sm:pt-7 pb-5 sm:pb-7" aria-label="The path">
          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 mb-2">
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-foreground/55">
              <span className="text-accent mr-3">01</span>the path
            </div>
            <p className="font-mono text-[11px] text-foreground/50 leading-relaxed">
              The neighbours stay put; the word moves.
              <span className="hidden sm:inline"> Lines join it to its three closest that year.</span>
            </p>
          </div>
          <Constellation journey={j} yearIndex={yearIndex} />
          <div className="mt-5 sm:mt-6 pt-5 border-t border-white/[0.07] grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 sm:gap-x-6">
            <button
              onClick={() => {
                if (atEnd) setYearIndex(0);
                setPlaying(atEnd ? true : !playing);
              }}
              aria-label={transport}
              title={transport}
              className="btn-transport"
            >
              {transport === "pause" ? (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                  <rect x="2" y="1" width="3.5" height="12" rx="1" />
                  <rect x="8.5" y="1" width="3.5" height="12" rx="1" />
                </svg>
              ) : transport === "play" ? (
                <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                  <path d="M3 1.2v11.6a.6.6 0 0 0 .9.5l9-5.8a.6.6 0 0 0 0-1L3.9.7a.6.6 0 0 0-.9.5Z" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M2.5 8a5.5 5.5 0 1 0 1.8-4.1" />
                  <path d="M2.5 2v3h3" />
                </svg>
              )}
            </button>
            <div className="min-w-0">
              <input
                type="range"
                min={0}
                max={ny - 1}
                step={1}
                value={yearIndex}
                aria-label="Year"
                aria-valuetext={String(j.years[yearIndex])}
                onChange={(e) => setYear(parseInt(e.target.value, 10))}
                className="w-full block year-slider"
              />
              {/* mouse shortcut only; the slider above is the keyboard control */}
              <div className="year-ticks mt-2 font-mono text-[10px] sm:text-[11px] tabular-nums" aria-hidden>
                {j.years.map((yr, i) => (
                  <span key={yr} onClick={() => setYear(i)} className={i === yearIndex ? "text-foreground" : "text-foreground/45 hover:text-foreground/80"}>
                    <i className="block w-px h-1.5" style={{ background: j.kind === "flip" && i === j.split ? "#f4b860" : "currentColor" }} />
                    <span className={ny > 7 && i % 2 === 1 ? "hidden md:inline" : ""}>
                      <span className="md:hidden">’{String(yr).slice(2)}</span>
                      <span className="hidden md:inline">{yr}</span>
                    </span>
                  </span>
                ))}
              </div>
            </div>
            <AnimatePresence mode="popLayout">
              <motion.span
                key={yearIndex}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
                className="font-display text-4xl sm:text-6xl leading-none tabular-nums w-[4.5rem] sm:w-32 text-right shrink-0"
              >
                {j.years[yearIndex]}
              </motion.span>
            </AnimatePresence>
          </div>
          {j.rare.some(Boolean) && (
            <p className="mt-4 font-mono text-[11px] text-foreground/50 leading-relaxed">
              Hollow dots are years when it was too rare to place reliably.
            </p>
          )}
        </section>

        {/* the company it kept */}
        <Section
          n="02"
          name="the company it kept"
          title={j.kind === "steady" ? "Same company, every year" : "Where the lines cross"}
          lede={
            j.kind === "steady"
              ? "How close it sat to its nearest neighbours each year. Flat lines mean nothing changed."
              : "How close it sat to each neighbour, year by year. Where the lines cross is where the meaning changed hands."
          }
        >
          <Currents journey={j} yearIndex={yearIndex} onYear={setYear} />
        </Section>

        {/* evidence */}
        <Section
          n="03"
          name="the evidence"
          title="How sure is this?"
          lede={
            j.faint ? (
              <>
                <span className="text-foreground">Read this one as a sketch.</span> At about{" "}
                {meanPm < 1 ? meanPm.toFixed(1) : Math.round(meanPm)} uses per million words, a word’s position wobbles
                by {noiseFloor(meanPm).toFixed(2)} from one year to the next through sampling alone.
              </>
            ) : (
              <>
                At this frequency a word’s position wobbles by about {noiseFloor(meanPm).toFixed(2)} a year through
                sampling alone, so movements larger than that are real.
              </>
            )
          }
        >
          <div className="grid md:grid-cols-2 gap-5 sm:gap-6">
            <div className="panel p-6 sm:p-8">
              <h3 className="font-display text-2xl sm:text-3xl">Its fingerprint</h3>
              <p className="mt-2 mb-6 text-sm text-foreground/60 leading-relaxed">
                Each square compares the word with itself in two different years. One even field means one meaning. Two
                bright blocks mean two, and the seam between them is the year it changed.
              </p>
              <Fingerprint journey={j} yearIndex={yearIndex} />
            </div>
            <div className="panel p-6 sm:p-8 flex flex-col">
              <h3 className="font-display text-2xl sm:text-3xl">How often it was used</h3>
              <p className="mt-2 mb-6 text-sm text-foreground/60 leading-relaxed">
                Uses per year in roughly a billion words of web text.
              </p>
              <div className="mt-auto">
                <Frequency j={j} yearIndex={yearIndex} onYear={setYear} />
              </div>
            </div>
          </div>
        </Section>

        {/* onward */}
        <section className="mt-20 sm:mt-28 lg:mt-36">
          <div className="eyebrow mb-8 sm:mb-10">
            <b>04</b>
            keep following
          </div>
          <div className="grid lg:grid-cols-2 gap-x-14 xl:gap-x-20 gap-y-10">
            {[
              { label: "its neighbours, old and new", ws: neighbours.slice(0, 12) },
              { label: "other words that moved", ws: more.slice(0, neighbours.length ? 10 : 14) },
            ]
              .filter((g) => g.ws.length > 0)
              .map((g) => (
                <div key={g.label}>
                  <h3 className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/50 mb-4">{g.label}</h3>
                  <div className="flex flex-wrap gap-x-5 sm:gap-x-7 gap-y-1 font-display text-3xl sm:text-4xl xl:text-5xl leading-tight">
                    {g.ws.map((w) => (
                      <Link
                        key={w}
                        href={`/w/${encodeURIComponent(w)}`}
                        className="text-foreground/55 hover:text-accent transition-colors"
                      >
                        {w}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
          </div>
          {neighbours.length > 0 && (
            <div className="mt-10 flex flex-wrap items-baseline gap-x-5 gap-y-2 font-mono text-xs">
              <span className="text-foreground/45 uppercase tracking-[0.18em] text-[10px]">compare {j.word} with</span>
              {neighbours.slice(0, 8).map((w) => (
                <Link key={w} href={pairHref(j.word, w)} className="text-foreground/70 hover:text-accent transition-colors">
                  {w} →
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
