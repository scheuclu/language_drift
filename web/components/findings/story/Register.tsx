"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useWidth } from "@/components/journey/useSize";
import { YearBar } from "./YearBar";
import { useYearPlayer } from "./useYearPlayer";
import { GOLD, at, fmt } from "./util";

type Word = { w: string; pm: number[]; x: number };
type Props = { years: number[]; base: number; words: Word[]; sum: number[] };

/** The summed series, drawn up to the playhead. Zero-based. */
function SumChart({ years, sum, t, baseI }: { years: number[]; sum: number[]; t: number; baseI: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const height = w >= 440 ? 460 : 250;
  const last = years.length - 1;
  const padL = 4;
  const padR = 14;
  const padT = 26;
  const padB = 22;
  const top = 3000;
  const x = (i: number) => padL + (i / last) * Math.max(w - padL - padR, 1);
  const y = (v: number) => padT + (1 - v / top) * (height - padT - padB);
  const line = sum.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(last).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const v = at(sum, t);
  const narrow = w < 420;
  return (
    <div ref={ref} style={{ height }}>
      {w > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={`Combined frequency of the words: ${years.map((yr, i) => `${yr} ${fmt(sum[i])}`).join(", ")} uses per million words`}
          className="block"
        >
          <defs>
            <linearGradient id="regfill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={GOLD} stopOpacity={0.3} />
              <stop offset="100%" stopColor={GOLD} stopOpacity={0} />
            </linearGradient>
            <clipPath id="regclip">
              <rect x={0} y={0} width={x(t) + 0.5} height={height} />
            </clipPath>
          </defs>
          {[1000, 2000, 3000].map((g) => (
            <g key={g}>
              <line x1={padL} x2={w - padR} y1={y(g)} y2={y(g)} stroke="rgba(232,230,224,0.07)" />
              <text x={padL} y={y(g) - 4} className="fill-foreground/40 font-mono" fontSize={10}>
                {g.toLocaleString("en-US")}
              </text>
            </g>
          ))}
          <line x1={padL} x2={w - padR} y1={y(0)} y2={y(0)} stroke="rgba(232,230,224,0.18)" />
          <line x1={x(baseI)} x2={x(baseI)} y1={padT + 8} y2={y(0)} stroke="rgba(232,230,224,0.3)" strokeDasharray="2 4" />
          <text x={x(baseI) - 6} y={padT + 18} textAnchor="end" className="fill-foreground/60 font-mono" fontSize={11}>
            {narrow ? "ChatGPT, Nov 2022" : "ChatGPT released, Nov 2022"}
          </text>
          {/* the years still to come, faint */}
          <path d={line} fill="none" stroke="rgba(232,230,224,0.16)" strokeWidth={1.5} strokeDasharray="1 5" strokeLinecap="round" />
          <g clipPath="url(#regclip)">
            <path d={area} fill="url(#regfill)" />
            <path d={line} fill="none" stroke={GOLD} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
          </g>
          <circle cx={x(t)} cy={y(v)} r={5} fill={GOLD} stroke="#07080c" strokeWidth={2} />
          {[0, baseI, last].map((i) => (
            <text
              key={i}
              x={x(i)}
              y={height - 5}
              textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"}
              className="fill-foreground/45 font-mono"
              fontSize={10}
            >
              {years[i]}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}

/**
 * Keeps the controls at the bottom of the screen while the stage is in view
 * and their own place in the page is still below the fold. (The site's body
 * clips horizontal overflow, which rules out position: sticky.)
 */
function useDock(stage: React.RefObject<HTMLElement | null>, slot: React.RefObject<HTMLElement | null>) {
  const [dock, setDock] = useState({ on: false, h: 0 });
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      const a = stage.current;
      const b = slot.current;
      if (!a || !b) return;
      const vh = window.innerHeight;
      const h = (b.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0;
      const on = a.getBoundingClientRect().top < vh * 0.55 && b.getBoundingClientRect().top > vh - h - 12;
      setDock((p) => (p.on === on && p.h === h ? p : { on, h }));
    };
    const queue = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    queue();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [stage, slot]);
  return dock;
}

/**
 * The words themselves. A word's size is its frequency in the last year and
 * never changes, so nothing reflows; its brightness and the bar under it
 * follow its frequency in the year shown, as a share of the last year.
 */
export function Register({ years, base, words, sum }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const dock = useDock(ref, slot);
  const { t, playing, toggle, seek } = useYearPlayer(years.length, ref);
  const last = years.length - 1;
  const baseI = years.indexOf(base);
  const sorted = useMemo(() => [...words].sort((a, b) => a.w.localeCompare(b.w)), [words]);
  const v = at(sum, t);
  const year = years[Math.round(t)];
  const caption =
    t < 2.5
      ? `Flat: ${fmt(sum[0])}, ${fmt(sum[1])}, ${fmt(sum[2])} in the first three years.`
      : t <= baseI
        ? `Creeping up: ${fmt(sum[2])} in ${years[2]}, ${fmt(sum[baseI])} by ${base}.`
        : `${(v / sum[baseI]).toFixed(1)}× the ${base} level.`;

  return (
    <div ref={ref}>
      <div className="stage p-5 sm:p-8 xl:p-10">
        <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-x-12 gap-y-8">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/55">
              all {words.length} words, uses per million words
            </div>
            <div className="mt-3 flex items-baseline gap-4">
              <div className="font-display text-6xl sm:text-7xl leading-none tabular-nums">{fmt(v)}</div>
              <div className="font-display text-3xl sm:text-4xl leading-none tabular-nums text-foreground/55">{year}</div>
            </div>
            <p className="mt-3 text-sm sm:text-base text-foreground/70 min-h-[3rem] sm:min-h-0" aria-live="off">
              {caption}
            </p>
            <div className="mt-2">
              <SumChart years={years} sum={sum} t={t} baseI={baseI} />
            </div>
          </div>

          <div>
            <div className="font-mono text-[11px] leading-relaxed uppercase tracking-[0.16em] text-foreground/55">
              each word in {year}: brightness and bar show how much of its {years[last]} frequency it had reached
            </div>
            <ul className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1.5 sm:gap-x-4 sm:gap-y-2 text-[12px] sm:text-[14px] xl:text-[15px]">
              {sorted.map((x) => {
                const share = Math.min(1, at(x.pm, t) / x.pm[last]);
                return (
                  <li key={x.w} style={{ fontSize: `${(0.82 + 0.115 * Math.sqrt(x.pm[last])).toFixed(2)}em` }}>
                    <Link
                      href={`/w/${encodeURIComponent(x.w)}`}
                      title={`${x.w}: ${fmt(x.pm[baseI])} per million in ${base}, ${fmt(x.pm[last])} in ${years[last]}`}
                      className="relative block font-display leading-[1.15] pb-[3px] hover:text-accent transition-colors"
                      style={{ color: `rgba(232,230,224,${(0.3 + 0.7 * share).toFixed(3)})` }}
                    >
                      {x.w}
                      <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-white/[0.07]" aria-hidden />
                      <span
                        className="absolute left-0 bottom-0 h-[2px] rounded-full"
                        style={{ width: `${(share * 100).toFixed(1)}%`, background: GOLD }}
                        aria-hidden
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-5 font-mono text-[11px] text-foreground/45">
              size: frequency in {years[last]} · tap a word for its own page
            </div>
          </div>
        </div>
      </div>

      {/* stays within reach while the field is on screen */}
      <div ref={slot} className="mt-4" style={{ minHeight: dock.h || undefined }}>
      <div
        className={`rounded-3xl border border-white/10 bg-[#0b0c12]/90 backdrop-blur-md px-4 py-3 sm:px-6 sm:py-4 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.9)] ${
          dock.on ? "fixed z-40 bottom-3 inset-x-3 sm:inset-x-8 lg:inset-x-12 mx-auto max-w-[1264px]" : ""
        }`}
      >
        <YearBar years={years} t={t} playing={playing} toggle={toggle} seek={seek} markYear={base} label="the new register">
          <div className="text-right shrink-0 w-[4.25rem] sm:w-28">
            <div className="font-display text-3xl sm:text-5xl leading-none tabular-nums">{year}</div>
            <div className="mt-1 font-mono text-[10px] sm:text-[11px] text-foreground/55 tabular-nums">{fmt(v)} / M</div>
          </div>
        </YearBar>
      </div>
      </div>
    </div>
  );
}
