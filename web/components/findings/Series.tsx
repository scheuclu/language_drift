"use client";

import { useState } from "react";
import { useWidth } from "@/components/journey/useSize";

const INK = "#f4b860";
const fmt = (v: number) => (v >= 100 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(0) : v.toFixed(1));

type Props = {
  years: number[];
  pm: number[];
  /** Pixel height of the plot. */
  height?: number;
  /** A year to mark with a vertical rule and a caption. */
  mark?: { year: number; label: string };
  /** Label the highest point with its value. */
  labelPeak?: boolean;
  /** Label the last point with its value. */
  labelEnd?: boolean;
  /** Read out for screen readers. */
  title: string;
};

/** One series of uses per million, 2014–2025, on a zero-based axis. */
export function Series({ years, pm, height = 120, mark, labelPeak, labelEnd, title }: Props) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 6;
  const padR = labelEnd ? 44 : 10;
  const padT = 22;
  const padB = 20;
  const max = Math.max(...pm) || 1;
  const peak = pm.indexOf(Math.max(...pm));
  const last = pm.length - 1;
  const x = (i: number) => padL + (i / last) * Math.max(w - padL - padR, 1);
  const y = (v: number) => padT + (1 - v / max) * (height - padT - padB);
  const line = pm.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(last).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const gid = `g${title.replace(/\W+/g, "")}`;
  const markI = mark ? years.indexOf(mark.year) : -1;

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const t = (e.clientX - r.left - padL) / Math.max(w - padL - padR, 1);
    setHover(Math.max(0, Math.min(last, Math.round(t * last))));
  };
  const tipLeft = hover !== null && x(hover) > w / 2;

  return (
    <div ref={ref} className="relative select-none" style={{ height }}>
      {w > 0 && (
        <svg
          width={w}
          height={height}
          role="img"
          aria-label={`${title}: ${years.map((yr, i) => `${yr} ${fmt(pm[i])}`).join(", ")} uses per million words`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          className="block touch-pan-y"
        >
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={INK} stopOpacity={0.28} />
              <stop offset="100%" stopColor={INK} stopOpacity={0} />
            </linearGradient>
          </defs>
          <line x1={padL} x2={w - padR} y1={y(0)} y2={y(0)} stroke="rgba(232,230,224,0.14)" />
          {markI >= 0 && (
            <>
              <line x1={x(markI)} x2={x(markI)} y1={padT - 6} y2={y(0)} stroke="rgba(232,230,224,0.28)" strokeDasharray="2 4" />
              <text
                x={x(markI) + (markI < 3 ? 6 : -6)}
                y={padT + 4}
                textAnchor={markI < 3 ? "start" : "end"}
                className="fill-foreground/55 font-mono"
                fontSize={11}
              >
                {mark!.label}
              </text>
            </>
          )}
          <path d={area} fill={`url(#${gid})`} />
          <path d={line} fill="none" stroke={INK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {labelPeak && hover === null && peak !== last && (
            <>
              <circle cx={x(peak)} cy={y(pm[peak])} r={4} fill={INK} stroke="#07080c" strokeWidth={2} />
              <text
                x={x(peak)}
                y={y(pm[peak]) - 9}
                textAnchor={peak < 2 ? "start" : peak > last - 2 ? "end" : "middle"}
                className="fill-foreground/80 font-mono"
                fontSize={11}
              >
                {fmt(pm[peak])}
              </text>
            </>
          )}
          {(labelEnd || (labelPeak && peak === last)) && hover === null && (
            <>
              <circle cx={x(last)} cy={y(pm[last])} r={4} fill={INK} stroke="#07080c" strokeWidth={2} />
              <text
                x={labelEnd ? x(last) + 8 : x(last)}
                y={labelEnd ? y(pm[last]) + 4 : y(pm[last]) - 9}
                textAnchor={labelEnd ? "start" : "end"}
                className="fill-foreground/80 font-mono"
                fontSize={11}
              >
                {fmt(pm[last])}
              </text>
            </>
          )}
          {hover !== null && (
            <>
              <line x1={x(hover)} x2={x(hover)} y1={padT - 6} y2={y(0)} stroke="rgba(232,230,224,0.35)" />
              <circle cx={x(hover)} cy={y(pm[hover])} r={4.5} fill={INK} stroke="#07080c" strokeWidth={2} />
            </>
          )}
          <text x={padL} y={height - 4} className="fill-foreground/40 font-mono" fontSize={10}>
            {years[0]}
          </text>
          <text x={w - padR} y={height - 4} textAnchor="end" className="fill-foreground/40 font-mono" fontSize={10}>
            {years[last]}
          </text>
        </svg>
      )}
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-0 px-2 py-1 rounded-md bg-[#14151c] border border-white/10 font-mono text-[11px] whitespace-nowrap text-foreground/90"
          style={tipLeft ? { right: w - x(hover) + 10 } : { left: x(hover) + 10 }}
        >
          <span className="text-foreground/55">{years[hover]}</span> {fmt(pm[hover])} per million
        </div>
      )}
    </div>
  );
}
