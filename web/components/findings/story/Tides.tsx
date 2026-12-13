"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useRef, useState } from "react";
import { useWidth } from "@/components/journey/useSize";
import { useReducedMotion, useSeen } from "./useYearPlayer";
import { BLUE, GOLD, GREY, fmt } from "./util";

type Tide = { kind: string; label: string; words: string[]; pm: number[]; peak: number };
type Group = { kind: string; name: string; note: string };

const INK: Record<string, string> = { rose: GOLD, left: GREY, event: BLUE };
const ROW = 76;
const SWEEP = 2.6; // seconds for the timeline to draw in, left to right

function Row({
  t,
  years,
  ink,
  cursor,
  setCursor,
  shown,
  still,
}: {
  t: Tide;
  years: number[];
  ink: string;
  cursor: number | null;
  setCursor: (i: number | null) => void;
  shown: boolean;
  still: boolean;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const last = years.length - 1;
  const padX = 14;
  const padT = 20;
  const padB = 4;
  const max = Math.max(...t.pm);
  const peak = t.pm.indexOf(max);
  const x = (i: number) => padX + (i / last) * Math.max(w - 2 * padX, 1);
  const y = (v: number) => padT + (1 - v / max) * (ROW - padT - padB);
  const line = t.pm.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(last).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const id = `tide${t.label.replace(/\W+/g, "")}`;
  const at = cursor ?? peak;
  const anchor = at < 2 ? "start" : at > last - 2 ? "end" : "middle";
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const f = (e.clientX - r.left - padX) / Math.max(w - 2 * padX, 1);
    setCursor(Math.max(0, Math.min(last, Math.round(f * last))));
  };
  const open = shown || still;
  return (
    <div ref={ref} style={{ height: ROW }}>
      {w > 0 && (
        <svg
          width={w}
          height={ROW}
          role="img"
          aria-label={`${t.label}: ${years.map((yr, i) => `${yr} ${fmt(t.pm[i])}`).join(", ")} uses per million words; highest in ${t.peak}`}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={(e) => e.pointerType === "mouse" && setCursor(null)}
          className="block touch-pan-y select-none"
        >
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={ink} stopOpacity={0.42} />
              <stop offset="100%" stopColor={ink} stopOpacity={0.04} />
            </linearGradient>
            <clipPath id={`${id}c`}>
              <motion.rect x={0} y={0} height={ROW} initial={false} animate={{ width: open ? w : 0 }} transition={{ duration: still ? 0 : SWEEP, ease: "linear" }} />
            </clipPath>
          </defs>
          {years.map((yr, i) => (
            <line key={yr} x1={x(i)} x2={x(i)} y1={0} y2={ROW} stroke={`rgba(232,230,224,${i === 0 || i === last || yr % 2 === 0 ? 0.07 : 0.035})`} />
          ))}
          <line x1={0} x2={w} y1={y(0)} y2={y(0)} stroke="rgba(232,230,224,0.16)" />
          <g clipPath={`url(#${id}c)`}>
            <path d={area} fill={`url(#${id})`} />
            <path d={line} fill="none" stroke={ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          </g>
          {cursor !== null && <line x1={x(cursor)} x2={x(cursor)} y1={0} y2={ROW} stroke="rgba(232,230,224,0.4)" />}
          <g
            style={{
              opacity: open ? 1 : 0,
              transition: still || cursor !== null ? "none" : `opacity 0.35s ease ${((peak / last) * SWEEP).toFixed(2)}s`,
            }}
          >
            <circle cx={x(at)} cy={y(t.pm[at])} r={4} fill={ink} stroke="#07080c" strokeWidth={2} />
            <text
              x={x(at) + (anchor === "start" ? -4 : anchor === "end" ? 4 : 0)}
              y={Math.max(11, y(t.pm[at]) - 9)}
              textAnchor={anchor}
              className="fill-foreground/90 font-mono"
              fontSize={11}
              style={{ paintOrder: "stroke", stroke: "#07080c", strokeWidth: 3, strokeLinejoin: "round" }}
            >
              {fmt(t.pm[at])}
              {cursor === null ? ` in ${years[at]}` : ""}
            </text>
          </g>
        </svg>
      )}
    </div>
  );
}

function Axis({ years, cursor }: { years: number[]; cursor: number | null }) {
  const last = years.length - 1;
  return (
    <div className="relative h-5 mx-[14px] font-mono text-[10px] sm:text-[11px] tabular-nums" aria-hidden>
      {years.map((yr, i) => (
        <span
          key={yr}
          className={`absolute top-0 -translate-x-1/2 ${cursor === i ? "text-foreground" : "text-foreground/45"} ${
            cursor === i
              ? ""
              : (cursor !== null && Math.abs(cursor - i) === 1) || (i % 2 === 1 && i !== last) || i === last - 1
                ? "hidden md:inline"
                : ""
          }`}
          style={{ left: `${(i / last) * 100}%` }}
        >
          <span className="md:hidden">’{String(yr).slice(2)}</span>
          <span className="hidden md:inline">{yr}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * Every family on one shared timeline, one row each, ordered by the year of
 * its peak. Each row is scaled to its own highest year (written on it), so
 * what reads across rows is timing, not size.
 */
export function Tides({ tides, years, groups }: { tides: Tide[]; years: number[]; groups: Group[] }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const still = useReducedMotion();
  const cols = "grid sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] gap-x-6";
  return (
    <div>
      {groups.map((g) => (
        <TideGroup key={g.kind} g={g} tides={tides} years={years} cols={cols} cursor={cursor} setCursor={setCursor} still={still} />
      ))}
      <p className="mt-6 font-mono text-[11px] text-foreground/45">
        {cursor === null ? "Tap or move across any row to read one year on all of them." : `Showing ${years[cursor]} on every row. `}
        {cursor !== null && (
          <button type="button" onClick={() => setCursor(null)} className="underline underline-offset-2 hover:text-foreground">
            back to the peaks
          </button>
        )}
      </p>
    </div>
  );
}

function TideGroup({
  g,
  tides,
  years,
  cols,
  cursor,
  setCursor,
  still,
}: {
  g: Group;
  tides: Tide[];
  years: number[];
  cols: string;
  cursor: number | null;
  setCursor: (i: number | null) => void;
  still: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useSeen(ref, 0.2);
  const rows = tides
    .filter((t) => t.kind === g.kind)
    .sort((a, b) => a.peak - b.peak || Math.max(...b.pm) - Math.max(...a.pm));
  return (
    <div className="mt-12">
      <h3 className="font-display text-3xl sm:text-4xl">{g.name}</h3>
      <p className="mt-2 text-sm sm:text-base text-foreground/55 max-w-2xl leading-relaxed">{g.note}</p>
      <div ref={ref} className="panel mt-6 px-4 py-5 sm:px-7 sm:py-6">
        <div className={cols}>
          <div className="hidden sm:block" />
          <Axis years={years} cursor={cursor} />
        </div>
        {rows.map((t) => (
          <div key={t.label} className={`${cols} items-end border-t border-white/[0.05] pt-3 sm:pt-0`}>
            <div className="sm:pb-2 min-w-0">
              <div className="font-display text-xl sm:text-2xl leading-tight">{t.label}</div>
              <div className="font-mono text-[11px] leading-relaxed text-foreground/50 sm:truncate lg:whitespace-normal">
                {t.words.map((w, i) => (
                  <span key={w}>
                    {i > 0 && ", "}
                    <Link href={`/w/${encodeURIComponent(w)}`} className="hover:text-accent transition-colors">
                      {w}
                    </Link>
                  </span>
                ))}
              </div>
            </div>
            <Row t={t} years={years} ink={INK[g.kind]} cursor={cursor} setCursor={setCursor} shown={shown} still={still} />
          </div>
        ))}
      </div>
    </div>
  );
}
