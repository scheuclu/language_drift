"use client";

import Link from "next/link";
import { line, curveMonotoneX } from "d3";
import { useMemo, useState } from "react";
import { ROLE_INK, type Journey, type Landmark } from "@/lib/journey";
import { useWidth } from "./useSize";

type Props = { journey: Journey; yearIndex: number; onYear: (i: number) => void };

// How close the word sat to each neighbour, year by year. Words it left are
// named at the left edge, words it joined at the right.
export function Currents({ journey, yearIndex, onYear }: Props) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hot, setHot] = useState<string | null>(null);
  const [hoverYear, setHoverYear] = useState<number | null>(null);
  const small = W < 640;
  const H = small ? 320 : W < 900 ? 420 : 480;
  const gutter = small ? 92 : 140;
  const top = 18;
  const bottom = 30;
  const ny = journey.years.length;

  const moved = journey.kind !== "steady";
  const series = useMemo(
    () => journey.landmarks.filter((l) => (moved ? l.role !== "stayed" : true)),
    [journey, moved],
  );

  const geo = useMemo(() => {
    if (!W || !series.length) return null;
    const all = series.flatMap((s) => s.sims);
    const lo = Math.min(0, ...all);
    const hi = Math.max(...all) * 1.05;
    const x = (i: number) => gutter + (i / (ny - 1)) * (W - gutter * 2);
    const y = (v: number) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bottom);
    const gen = line<number>()
      .x((_, i) => x(i))
      .y((v) => y(v))
      .curve(curveMonotoneX);
    const spread = (items: { l: Landmark; at: number }[]) => {
      const out = items.map((d) => ({ ...d })).sort((a, b) => a.at - b.at);
      const gap = small ? 14 : 19;
      for (let it = 0; it < 40; it++)
        for (let i = 1; i < out.length; i++)
          if (out[i].at - out[i - 1].at < gap) {
            const push = (gap - (out[i].at - out[i - 1].at)) / 2;
            out[i - 1].at -= push;
            out[i].at += push;
          }
      return out;
    };
    const leftLabels = spread(
      series.filter((s) => (moved ? s.role === "left" : false)).map((l) => ({ l, at: y(l.sims[0]) })),
    );
    const rightLabels = spread(
      series.filter((s) => (moved ? s.role === "joined" : true)).map((l) => ({ l, at: y(l.sims[ny - 1]) })),
    );
    const ticks = [0, 0.2, 0.4, 0.6, 0.8].filter((t) => t >= lo && t <= hi);
    return { x, y, gen, leftLabels, rightLabels, ticks };
  }, [W, H, series, gutter, ny, small, moved]);

  if (!geo) return <div ref={ref} style={{ height: H }} />;
  const { x, y, gen, leftLabels, rightLabels, ticks } = geo;
  const focusYear = hoverYear ?? yearIndex;
  const ranked = [...series].sort((a, b) => b.sims[focusYear] - a.sims[focusYear]);

  const label = (d: { l: Landmark; at: number }, side: "l" | "r") => (
    <Link
      key={d.l.w}
      href={`/w/${encodeURIComponent(d.l.w)}`}
      onMouseEnter={() => setHot(d.l.w)}
      onMouseLeave={() => setHot(null)}
      className="absolute flex items-center gap-1.5 font-mono whitespace-nowrap hover:underline underline-offset-4"
      style={{
        top: d.at - (small ? 8 : 9),
        fontSize: small ? 10.5 : 13.5,
        ...(side === "l" ? { right: W - gutter + 8, flexDirection: "row-reverse" as const } : { left: W - gutter + 8 }),
        color: hot && hot !== d.l.w ? "rgba(232,230,224,0.3)" : "rgba(232,230,224,0.88)",
      }}
    >
      <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: ROLE_INK[d.l.role] }} />
      {small && d.l.w.length > 11 ? `${d.l.w.slice(0, 10)}…` : d.l.w}
    </Link>
  );

  return (
    <div>
      {moved && (
        <div className="flex gap-5 mb-4 font-mono text-[11px] sm:text-xs text-foreground/70">
          <span className="flex items-center gap-2">
            <span className="w-4 h-0.5 rounded" style={{ background: ROLE_INK.left }} /> drifted away from
          </span>
          <span className="flex items-center gap-2">
            <span className="w-4 h-0.5 rounded" style={{ background: ROLE_INK.joined }} /> moved in with
          </span>
          {journey.rare.some(Boolean) && (
            <span className="hidden sm:flex items-center gap-2 text-foreground/45">
              <span className="w-3 h-3 rounded-sm bg-white/[0.07]" /> too rare to place
            </span>
          )}
        </div>
      )}
      <div ref={ref} className="relative" style={{ height: H }}>
        <svg
          width={W}
          height={H}
          className="absolute inset-0 overflow-visible"
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const t = (e.clientX - r.left - gutter) / (W - gutter * 2);
            setHoverYear(Math.max(0, Math.min(ny - 1, Math.round(t * (ny - 1)))));
          }}
          onMouseLeave={() => setHoverYear(null)}
          onClick={() => hoverYear !== null && onYear(hoverYear)}
        >
          {/* years too rare to place */}
          {journey.rare.map((r, i) =>
            r ? (
              <rect
                key={i}
                x={x(i) - (W - gutter * 2) / (ny - 1) / 2}
                width={(W - gutter * 2) / (ny - 1)}
                y={top}
                height={H - top - bottom}
                fill="rgba(232,230,224,0.035)"
              />
            ) : null,
          )}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={gutter} x2={W - gutter} y1={y(t)} y2={y(t)} stroke="rgba(232,230,224,0.07)" />
              <text x={gutter - 6} y={y(t) + 3} textAnchor="end" fontSize={10} className="font-mono" fill="rgba(232,230,224,0.45)">
                {leftLabels.length ? "" : t.toFixed(1)}
              </text>
            </g>
          ))}
          {!small && (
            <text x={gutter} y={top - 6} fontSize={10.5} className="font-mono" fill="rgba(232,230,224,0.5)">
              ↑ closer in meaning
            </text>
          )}
          {journey.years.map((yr, i) =>
            small && i % 2 === 1 ? null : (
              <text key={yr} x={x(i)} y={H - 8} textAnchor="middle" fontSize={small ? 10 : 11.5} className="font-mono" fill={i === focusYear ? "#e8e6e0" : "rgba(232,230,224,0.5)"}>
                {small ? `’${String(yr).slice(2)}` : yr}
              </text>
            ),
          )}
          {journey.kind === "flip" && (
            <g>
              <line x1={x(journey.split - 0.5)} x2={x(journey.split - 0.5)} y1={top} y2={H - bottom} stroke="rgba(244,184,96,0.5)" strokeDasharray="3 4" />
              <text x={x(journey.split - 0.5)} y={top - 6} textAnchor="middle" fontSize={10} className="font-mono" fill="#f4b860">
                the flip
              </text>
            </g>
          )}
          <line x1={x(focusYear)} x2={x(focusYear)} y1={top} y2={H - bottom} stroke="rgba(232,230,224,0.28)" />
          {series.map((s) => {
            const dim = hot !== null && hot !== s.w;
            return (
              <path
                key={s.w}
                d={gen(s.sims) ?? ""}
                fill="none"
                stroke={ROLE_INK[s.role]}
                strokeWidth={hot === s.w ? 3.5 : small ? 2 : 2.25}
                strokeOpacity={dim ? 0.15 : s.role === "stayed" ? 0.6 : 0.9}
                strokeLinejoin="round"
              />
            );
          })}
          {series.map((s) => (
            <circle key={s.w} cx={x(focusYear)} cy={y(s.sims[focusYear])} r={small ? 4 : 4.5} fill={ROLE_INK[s.role]} stroke="#07080c" strokeWidth={2} opacity={hot !== null && hot !== s.w ? 0.2 : 1} />
          ))}
        </svg>
        {leftLabels.map((d) => label(d, "l"))}
        {rightLabels.map((d) => label(d, "r"))}

        {hoverYear !== null && (
          <div
            className="absolute z-10 pointer-events-none rounded-lg border border-white/10 bg-[#0d0e13]/95 backdrop-blur px-3 py-2 font-mono text-[11px] shadow-xl"
            style={{
              top: top + 4,
              ...(hoverYear > ny / 2 ? { right: W - x(hoverYear) + 12 } : { left: x(hoverYear) + 12 }),
            }}
          >
            <div className="text-foreground mb-1">
              closest in {journey.years[hoverYear]}
              {journey.rare[hoverYear] && <span className="text-muted"> · word too rare this year</span>}
            </div>
            {ranked.slice(0, 5).map((s) => (
              <div key={s.w} className="flex items-center gap-2 text-foreground/75">
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: ROLE_INK[s.role] }} />
                <span className="flex-1">{s.w}</span>
                <span className="tabular-nums text-foreground/50">{s.sims[hoverYear].toFixed(2)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
