"use client";

import { useState } from "react";
import { useWidth } from "@/components/journey/useSize";

export type LineSeries = { name: string; ink: string; values: (number | null)[] };

type Props = {
  years: number[];
  series: LineSeries[];
  height?: number;
  /** Fixed vertical range; by default it spans the data and always includes zero. */
  domain?: [number, number];
  /** A horizontal band, for example the start level plus and minus the usual noise. */
  band?: { lo: number; hi: number; label: string };
  /** Print each series' name beside its last point. */
  names?: boolean;
  /** Draw the value gridlines and their numbers. */
  ticks?: boolean;
  /** "pm" prints uses per million; the default prints two decimals. */
  kind?: "sim" | "pm";
  /** What the numbers are, for the hover readout and screen readers. */
  unit: string;
  title: string;
};

const f2 = (v: number) => v.toFixed(2).replace("-", "−");
const fpm = (v: number) => (v >= 100 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(0) : v.toFixed(1));

/** A few lines over 2014–2025 on one axis. Years with no value are left open. */
export function Lines({ years, series, height = 150, domain, band, names, ticks, kind = "sim", unit, title }: Props) {
  const format = kind === "pm" ? fpm : f2;
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const lo = domain ? domain[0] : Math.min(0, ...all, band?.lo ?? 0);
  const hiRaw = domain ? domain[1] : Math.max(...all, band?.hi ?? 0);
  const hi = hiRaw - lo < 1e-6 ? lo + 1 : hiRaw;
  const longest = Math.max(...series.map((s) => s.name.length), 0);
  const padL = ticks ? 34 : 6;
  // Room for "name 0.00" beside the last point; in a narrow card the value is
  // dropped (it is in the hover readout) before the name is ever cut.
  const need = (chars: number) => chars * 6.7 + 14;
  const roomy = need(longest + 5) <= w * 0.42;
  const padR = names ? Math.min(need(longest + (roomy ? 5 : 0)), w * 0.5) : 40;
  const padT = 24;
  const padB = 22;
  const last = years.length - 1;
  const inner = Math.max(w - padL - padR, 1);
  const x = (i: number) => padL + (i / last) * inner;
  const y = (v: number) => padT + (1 - (v - lo) / (hi - lo)) * (height - padT - padB);

  const path = (vals: (number | null)[]) => {
    let d = "";
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
      pen = true;
    });
    return d;
  };
  const lastIndex = (vals: (number | null)[]) => {
    for (let i = vals.length - 1; i >= 0; i--) if (vals[i] !== null) return i;
    return -1;
  };

  // End labels, nudged apart so two lines that finish close do not overprint.
  const ends = series
    .map((s) => {
      const i = lastIndex(s.values);
      return i < 0 ? null : { s, i, v: s.values[i] as number, at: y(s.values[i] as number) };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null)
    .sort((a, b) => a.at - b.at);
  for (let k = 1; k < ends.length; k++) if (ends[k].at - ends[k - 1].at < 13) ends[k].at = ends[k - 1].at + 13;

  const step = hi - lo > 1.2 ? 0.5 : hi - lo > 0.5 ? 0.2 : 0.1;
  const grid: number[] = [];
  if (ticks) for (let t = Math.ceil(lo / step) * step; t <= hi + 1e-9; t += step) grid.push(Math.round(t * 100) / 100);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = (e.clientX - r.left - padL) / inner;
    setHover(Math.max(0, Math.min(last, Math.round(t * last))));
  };
  const tipLeft = hover !== null && x(hover) > w / 2;
  const label = series
    .map((s) => `${s.name}: ${years.map((yr, i) => (s.values[i] === null ? null : `${yr} ${format(s.values[i] as number)}`)).filter(Boolean).join(", ")}`)
    .join(". ");

  return (
    <div ref={ref} className="relative select-none" style={{ height }}>
      {w > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={`${title} (${unit}). ${label}`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          className="block touch-pan-y"
        >
          {band && (
            <>
              <rect x={padL} width={inner} y={y(band.hi)} height={Math.max(y(band.lo) - y(band.hi), 1)} fill="rgba(232,230,224,0.07)" />
              <text x={padL + inner - 4} y={y(band.hi) - 5} textAnchor="end" className="fill-foreground/45 font-mono" fontSize={10}>
                {band.label}
              </text>
            </>
          )}
          {grid.map((t) => (
            <g key={t}>
              <line x1={padL} x2={padL + inner} y1={y(t)} y2={y(t)} stroke={t === 0 ? "rgba(232,230,224,0.22)" : "rgba(232,230,224,0.07)"} />
              <text x={padL - 6} y={y(t) + 3.5} textAnchor="end" className="fill-foreground/45 font-mono" fontSize={10}>
                {t.toFixed(1)}
              </text>
            </g>
          ))}
          {!ticks && lo <= 0 && hi >= 0 && <line x1={padL} x2={padL + inner} y1={y(0)} y2={y(0)} stroke="rgba(232,230,224,0.14)" />}
          {series.map((s) => (
            <path key={s.name} d={path(s.values)} fill="none" stroke={s.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {hover === null &&
            ends.map((e) => (
              <g key={e.s.name}>
                <circle cx={x(e.i)} cy={y(e.v)} r={3.5} fill={e.s.ink} stroke="#07080c" strokeWidth={2} />
                <text x={x(e.i) + 8} y={e.at + 4} className="fill-foreground/80 font-mono" fontSize={11}>
                  {names ? `${e.s.name} ` : ""}
                  {(roomy || !names) && <tspan className="fill-foreground/55">{format(e.v)}</tspan>}
                </text>
              </g>
            ))}
          {hover !== null && (
            <>
              <line x1={x(hover)} x2={x(hover)} y1={padT - 6} y2={height - padB} stroke="rgba(232,230,224,0.35)" />
              {series.map((s) =>
                s.values[hover] === null ? null : (
                  <circle key={s.name} cx={x(hover)} cy={y(s.values[hover] as number)} r={4.5} fill={s.ink} stroke="#07080c" strokeWidth={2} />
                ),
              )}
            </>
          )}
          <text x={padL} y={height - 5} className="fill-foreground/40 font-mono" fontSize={10}>
            {years[0]}
          </text>
          <text x={padL + inner} y={height - 5} textAnchor="end" className="fill-foreground/40 font-mono" fontSize={10}>
            {years[last]}
          </text>
        </svg>
      )}
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 px-2.5 py-1.5 rounded-md bg-[#14151c] border border-white/10 font-mono text-[11px] whitespace-nowrap text-foreground/90"
          style={tipLeft ? { right: w - x(hover) + 10 } : { left: x(hover) + 10 }}
        >
          <div className="text-foreground/55">
            {years[hover]} · {unit}
          </div>
          {series.map((s) => (
            <div key={s.name} className="flex items-center gap-1.5">
              <span className="inline-block w-2 h-2 rounded-full" style={{ background: s.ink }} />
              {s.name} {s.values[hover] === null ? "not in use" : format(s.values[hover] as number)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
