"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { buildPair, INK_A, INK_B, pairHref, type Pair, type PairResult, type PairSide } from "@/lib/pair";
import { Series } from "@/components/findings/Series";
import { Lines } from "./Lines";
import { PairForm } from "./PairForm";

const f2 = (v: number) => v.toFixed(2).replace("-", "−");
const fpm = (v: number) => (v >= 100 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(0) : v.toFixed(1));

function Dot({ ink }: { ink: string }) {
  return <span className="inline-block w-2 h-2 rounded-full mr-2 align-middle" style={{ background: ink }} />;
}

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <div className="lg:border-l lg:border-white/10 lg:pl-6 lg:min-w-[13rem]">
      <div className="font-display text-4xl sm:text-5xl leading-none tabular-nums">{big}</div>
      <div className="mt-2 font-mono text-[11px] leading-snug text-foreground/60 max-w-[13rem]">{small}</div>
    </div>
  );
}

function Near({ side, other, ink, y0, y1, shared }: { side: PairSide; other: string; ink: string; y0: number; y1: number; shared: [string[], string[]] }) {
  const row = (label: string, ws: string[], both: string[]) => (
    <div className="mt-5">
      <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/45 mb-1.5">{label}</div>
      <div className="font-mono text-[13px] sm:text-sm leading-relaxed">
        {ws.length === 0 && <span className="text-foreground/40">no neighbours on record</span>}
        {ws.map((w, i) => (
          <span key={w}>
            {i > 0 && <span className="text-foreground/30">, </span>}
            <Link
              href={pairHref(side.word, w)}
              title={`compare ${side.word} with ${w}`}
              className={`hover:text-accent transition-colors ${both.includes(w) ? "text-foreground underline decoration-accent/70 underline-offset-4" : "text-foreground/70"}`}
            >
              {w}
            </Link>
          </span>
        ))}
      </div>
    </div>
  );
  return (
    <div className="panel p-6 sm:p-8">
      <h3 className="font-display text-3xl sm:text-4xl leading-none break-words">
        <Dot ink={ink} />
        <Link href={`/w/${encodeURIComponent(side.word)}`} className="hover:text-accent transition-colors">
          {side.word}
        </Link>
      </h3>
      {row(`beside it in ${y0}`, side.then, shared[0])}
      {row(`beside it in ${y1}`, side.now, shared[1])}
      <p className="mt-5 font-mono text-[11px] text-foreground/45 leading-relaxed">
        Each name opens {side.word} compared with that word. “{other}” itself is left out of the lists.
      </p>
    </div>
  );
}

function Body({ p }: { p: Pair }) {
  const { a, b } = p;
  const y0 = p.years[p.shared[0]];
  const y1 = p.years[p.shared[p.shared.length - 1]];
  const change = p.to - p.from;
  const times = Math.abs(change) / p.noise;
  const real = times >= 2.5 && Math.abs(change) >= 0.1;
  const short = p.shared.length < 6;
  const kicker = !real ? "held steady" : change > 0 ? "grew closer" : "drifted apart";
  const ends =
    p.span > 1
      ? [`${y0}–${String(p.years[p.shared[p.span - 1]]).slice(2)}`, `${p.years[p.shared[p.shared.length - p.span]]}–${String(y1).slice(2)}`]
      : [`${y0}`, `${y1}`];
  const late = [a, b].filter((s) => s.first !== null);

  return (
    <>
      <header className="grid lg:grid-cols-[minmax(0,1fr)_auto] gap-x-16 gap-y-10 lg:items-end">
        <div className="min-w-0">
          <span className="kicker">
            <span className="kicker-dot" />
            {kicker} · {y0} → {y1}
          </span>
          <h1 className="font-display text-[clamp(48px,10vw,148px)] leading-[0.9] tracking-[-0.02em] mt-5 break-words">
            {a.word} <em className="text-gold-violet">&amp;</em> {b.word}
          </h1>
          <p className="mt-7 font-display text-[clamp(22px,2.6vw,36px)] leading-[1.22] text-foreground/70 max-w-[26em]">
            {real ? (
              <>
                Their similarity went from {f2(p.from)} to {f2(p.to)}. A pair of words this common shifts by about {f2(p.noise)} from one year to the
                next, so this is {times >= 10 ? Math.round(times) : times.toFixed(1)} times the usual movement.
              </>
            ) : (
              <>
                Their similarity was {f2(p.from)} at the start and {f2(p.to)} at the end. A pair of words this common shifts by about {f2(p.noise)}{" "}
                from one year to the next, so that is not a change worth reading into.
              </>
            )}
            {late.map((s) => (
              <span key={s.word}> “{s.word}” was not in use before {s.first}, so earlier years are left out.</span>
            ))}
          </p>
        </div>
        <div className="grid grid-cols-3 lg:grid-cols-1 gap-x-5 gap-y-7 lg:pb-2">
          <Stat big={f2(p.from)} small={`similarity, ${ends[0]}`} />
          <Stat big={f2(p.to)} small={`similarity, ${ends[1]}`} />
          <Stat big={`${change >= 0 ? "+" : "−"}${f2(Math.abs(change))}`} small={`change; usual yearly noise ${f2(p.noise)}`} />
        </div>
      </header>

      <section className="stage mt-12 sm:mt-16 p-5 sm:p-8 xl:p-10" aria-label="Similarity by year">
        <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-foreground/55">
            <span className="text-accent mr-3">01</span>how alike, year by year
          </div>
          <p className="font-mono text-[11px] text-foreground/50 leading-relaxed">
            1 means used in the same contexts, 0 means unrelated.
          </p>
        </div>
        <div className="mt-4">
          <Lines
            years={p.years}
            series={[{ name: "similarity", ink: INK_A, values: p.sims }]}
            height={340}
            ticks
            band={{ lo: p.from - p.noise, hi: p.from + p.noise, label: "start level ± usual yearly noise" }}
            unit="cosine similarity"
            title={`Similarity of ${a.word} and ${b.word}`}
          />
        </div>
        <p className="mt-4 font-mono text-[11px] text-foreground/50 leading-relaxed max-w-3xl">
          The grey band is where the line would stay if nothing had changed: the starting level, plus and minus the amount by which nine in ten
          pairs of words this common move in a year.
          {short && <> Only {p.shared.length} years overlap, so each end is the average of {p.span === 1 ? "one year" : `${p.span} years`}.</>}
        </p>
      </section>

      <section className="mt-20 sm:mt-28">
        <div className="eyebrow mb-8 sm:mb-10">
          <b>02</b>how often each was used
        </div>
        <div className="grid md:grid-cols-2 gap-5 sm:gap-6">
          {[
            { s: a, ink: INK_A },
            { s: b, ink: INK_B },
          ].map(({ s, ink }) => (
            <div key={s.word} className="panel p-6 sm:p-8">
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="font-display text-2xl sm:text-3xl break-words min-w-0">
                  <Dot ink={ink} />
                  {s.word}
                </h3>
                <div className="font-mono text-[11px] text-foreground/55 shrink-0 tabular-nums">
                  {fpm(s.pm[0])} → {fpm(s.pm[s.pm.length - 1])} per million
                </div>
              </div>
              <div className="mt-4">
                <Series years={p.years} pm={s.pm} height={170} ink={ink} labelPeak title={`Frequency of ${s.word}`} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-5 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          Uses per million words of web text. Each chart has its own scale starting at zero, so compare the shapes, and read the sizes from the
          numbers. A word counts as in use in a year when it reaches 0.2 per million; only years when both did are compared above.
        </p>
      </section>

      <section className="mt-20 sm:mt-28">
        <div className="eyebrow mb-8 sm:mb-10">
          <b>03</b>the company each kept
        </div>
        <div className="grid md:grid-cols-2 gap-5 sm:gap-6">
          <Near side={a} other={b.word} ink={INK_A} y0={y0} y1={y1} shared={[p.sharedThen, p.sharedNow]} />
          <Near side={b} other={a.word} ink={INK_B} y0={y0} y1={y1} shared={[p.sharedThen, p.sharedNow]} />
        </div>
        <p className="mt-5 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          The eight nearest words to each in {y0} and in {y1}. Underlined words are neighbours of both in that year:{" "}
          {p.sharedThen.length} in {y0}, {p.sharedNow.length} in {y1}.
        </p>
      </section>

      <p className="mt-16 text-sm text-foreground/45 max-w-3xl leading-relaxed">
        Everything on this page is computed in your browser from the two words’ yearly vectors. Nothing here was chosen or filtered by hand. The
        noise figure was measured once, on every common word and its ten nearest neighbours, as the change in their similarity between
        consecutive years.
      </p>
    </>
  );
}

export function PairView({ a, b }: { a: string; b: string }) {
  const key = `${a}~${b}`;
  const [state, setState] = useState<{ key: string; r: PairResult } | null>(null);
  useEffect(() => {
    let live = true;
    buildPair(a, b).then((r) => {
      if (live) setState({ key, r });
    });
    return () => {
      live = false;
    };
  }, [a, b, key]);
  const r = state && state.key === key ? state.r : undefined;

  return (
    <main className="flex-1 pt-20 sm:pt-24 pb-24 sm:pb-32">
      <div className="page">
        <div className="flex flex-col items-start sm:flex-row sm:items-center sm:justify-between gap-4 mb-10 sm:mb-16">
          <Link href="/pair" className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted hover:text-foreground transition-colors shrink-0">
            ← all pairs
          </Link>
          <div className="w-full max-w-[420px]">
            <PairForm key={key} a={a} b={b} size="sm" />
          </div>
        </div>
        {r === undefined && (
          <div className="grid place-items-center py-32 text-center">
            <div>
              <div className="font-display text-5xl sm:text-7xl text-foreground/25 animate-pulse break-words">
                {a} &amp; {b}
              </div>
              <div className="mt-6 font-mono text-[11px] uppercase tracking-[0.22em] text-muted">comparing twelve years…</div>
            </div>
          </div>
        )}
        {r && !r.ok && (
          <div className="grid place-items-center py-24 text-center">
            <div className="max-w-lg">
              <div className="font-display text-5xl sm:text-7xl text-foreground/40 break-words">
                {[a, b].map((w, i) => (
                  <span key={i}>
                    {i > 0 && " & "}
                    <span className={r.missing.includes(w) ? "line-through decoration-1" : ""}>{w}</span>
                  </span>
                ))}
              </div>
              <p className="mt-6 text-foreground/70 leading-relaxed">
                {r.same
                  ? "That is the same word twice. Pick two different words."
                  : r.apart
                    ? "These two words were never in use in the same two years, so there is nothing to compare."
                    : `${r.missing.map((w) => `“${w}”`).join(" and ")} ${r.missing.length > 1 ? "are" : "is"} not in the vocabulary. A word had to reach 0.05 uses per million in at least two years to be included.`}
              </p>
            </div>
          </div>
        )}
        {r && r.ok && <Body p={r.pair} />}
      </div>
    </main>
  );
}
