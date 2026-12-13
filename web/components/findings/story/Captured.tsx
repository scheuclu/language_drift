"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useState } from "react";
import { useWidth } from "@/components/journey/useSize";
import { useReducedMotion } from "./useYearPlayer";
import { BLUE, PINK } from "./util";

type Item = { w: string; g: number; from: string[]; to: string[]; old: number[]; new: number[] };
type Topic = { id: string; title: string; seeds: string[]; years: number[]; words: Item[] };

const TOP = 0.85; // cosine at the top of every chart
const H = 104;

/** First year in which the word sat closer to the subject than to its old company, and stayed so. */
function crossing(it: Item) {
  let k = -1;
  for (let i = it.old.length - 1; i >= 0 && it.new[i] > it.old[i]; i--) k = i;
  return k;
}

function Cross({ it, years, span, still }: { it: Item; years: number[]; span: number[]; still: boolean }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const last = years.length - 1;
  const padL = 2;
  const padR = 30;
  const padT = 8;
  const padB = 16;
  const x = (i: number) => padL + (i / last) * Math.max(w - padL - padR, 1);
  const y = (v: number) => padT + (1 - Math.max(0, Math.min(TOP, v)) / TOP) * (H - padT - padB);
  const path = (a: number[]) => a.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const k = crossing(it);
  // end labels, kept at least 11px apart
  let yo = y(it.old[last]) + 3.5;
  let yn = y(it.new[last]) + 3.5;
  if (Math.abs(yo - yn) < 11) {
    const mid = (yo + yn) / 2;
    const up = yn <= yo ? -5.5 : 5.5;
    yn = mid + up;
    yo = mid - up;
  }
  const draw = still
    ? {}
    : { initial: { pathLength: 0 }, whileInView: { pathLength: 1 }, viewport: { once: true, amount: 0.4 }, transition: { duration: 1.3, ease: "easeInOut" as const } };
  const pop = still
    ? {}
    : { initial: { opacity: 0 }, whileInView: { opacity: 1 }, viewport: { once: true, amount: 0.4 }, transition: { delay: 1.1, duration: 0.4 } };
  return (
    <div ref={ref} style={{ height: H }}>
      {w > 0 && (
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`${it.w}: closeness to its 2014–16 company went from ${it.old[0]} to ${it.old[last]}; closeness to the subject went from ${it.new[0]} to ${it.new[last]}${k > 0 ? `; the lines cross in ${years[k]}` : ""}`}
          className="block"
        >
          <rect x={x(years.indexOf(span[0]))} width={x(years.indexOf(span[1])) - x(years.indexOf(span[0]))} y={padT} height={H - padT - padB} fill="rgba(232,230,224,0.04)" />
          <line x1={padL} x2={w - padR} y1={y(0)} y2={y(0)} stroke="rgba(232,230,224,0.16)" />
          <motion.path d={path(it.old)} fill="none" stroke={PINK} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" {...draw} />
          <motion.path d={path(it.new)} fill="none" stroke={BLUE} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" {...draw} />
          <motion.g {...pop}>
            <circle cx={x(last)} cy={y(it.old[last])} r={3} fill={PINK} stroke="#07080c" strokeWidth={1.5} />
            <circle cx={x(last)} cy={y(it.new[last])} r={3} fill={BLUE} stroke="#07080c" strokeWidth={1.5} />
            <text x={x(last) + 6} y={yo} className="fill-foreground/55 font-mono" fontSize={10}>
              {it.old[last].toFixed(2)}
            </text>
            <text x={x(last) + 6} y={yn} className="fill-foreground/90 font-mono" fontSize={10}>
              {it.new[last].toFixed(2)}
            </text>
            {k > 0 && (
              <text
                x={x(k)}
                y={H - 4}
                textAnchor="middle"
                className="fill-foreground/80 font-mono"
                fontSize={10}
              >
                {years[k]}
              </text>
            )}
            {k > 0 && <line x1={x(k)} x2={x(k)} y1={padT} y2={y(0)} stroke="rgba(232,230,224,0.3)" strokeDasharray="2 3" />}
          </motion.g>
          <text x={padL} y={H - 4} className="fill-foreground/40 font-mono" fontSize={10}>
            {years[0]}
          </text>
          {(k <= 0 || k < last - 2) && (
            <text x={w - padR} y={H - 4} textAnchor="end" className="fill-foreground/40 font-mono" fontSize={10}>
              {years[last]}
            </text>
          )}
        </svg>
      )}
    </div>
  );
}

const Key = ({ color, width }: { color: string; width: number }) => (
  <svg width="22" height="8" className="inline-block mr-1.5 align-middle" aria-hidden>
    <line x1="1" x2="21" y1="4" y2="4" stroke={color} strokeWidth={width} strokeLinecap="round" />
  </svg>
);

/** Each captured word as two lines: its old company falling away, the subject closing in. */
export function Captured({ topics, years }: { topics: Topic[]; years: number[] }) {
  const [sel, setSel] = useState(topics.find((x) => x.id === "crypto")?.id ?? topics[0].id);
  const still = useReducedMotion();
  const t = topics.find((x) => x.id === sel) ?? topics[0];
  const last = years.length - 1;
  const crossed = t.words.filter((x) => x.new[last] > x.old[last]).length;

  return (
    <div>
      <div role="tablist" aria-label="Subject" className="flex flex-wrap gap-2">
        {topics.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={x.id === sel}
            onClick={() => setSel(x.id)}
            className={`px-4 py-2 rounded-full border font-mono text-xs uppercase tracking-[0.14em] transition-colors ${
              x.id === sel ? "border-accent/60 bg-accent/10 text-foreground" : "border-white/10 text-foreground/55 hover:text-foreground hover:border-white/25"
            }`}
          >
            {x.title} <span className="text-foreground/45 tabular-nums">{x.words.length}</span>
          </button>
        ))}
      </div>

      <div className="panel mt-5 p-5 sm:p-8">
        <div className="grid lg:grid-cols-[minmax(0,1fr)_auto] gap-x-10 gap-y-4 lg:items-end">
          <div>
            <h3 className="font-display text-4xl sm:text-5xl leading-none">{t.title}</h3>
            <p className="mt-3 text-sm sm:text-base text-foreground/70 max-w-2xl leading-relaxed">
              {crossed} of {t.words.length} ended {years[last]} closer to the subject than to the company they kept in 2014–16.
              The subject is measured as: {t.seeds.join(", ")}.
            </p>
          </div>
          <div className="font-mono text-[11px] leading-relaxed text-foreground/60">
            <div>
              <Key color={PINK} width={1.75} />
              closeness to its 2014–16 company
            </div>
            <div>
              <Key color={BLUE} width={2.5} />
              closeness to the subject
            </div>
            <div className="text-foreground/40">shaded: {t.years[0]}–{t.years[1]} · scale 0 to {TOP}</div>
          </div>
        </div>

        <div key={t.id} className="mt-7 grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-5 sm:gap-x-8 gap-y-8">
          {t.words.map((it) => (
            <div key={it.w} className="min-w-0">
              <Link href={`/w/${encodeURIComponent(it.w)}`} className="block font-display text-2xl sm:text-3xl leading-tight truncate hover:text-accent transition-colors">
                {it.w}
              </Link>
              <div className="mt-2">
                <Cross it={it} years={years} span={t.years} still={still} />
              </div>
              <div className="mt-2 font-mono text-[11px] sm:text-xs leading-relaxed text-foreground/55">
                <div>
                  <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: PINK }} />
                  {it.from.join(", ")}
                </div>
                <div className="text-foreground/85">
                  <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: BLUE }} />
                  {it.to.join(", ")}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
