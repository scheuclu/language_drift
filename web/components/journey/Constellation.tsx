"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { line, curveCatmullRom } from "d3";
import { useMemo } from "react";
import { HERO_INK, ROLE_INK, type Journey } from "@/lib/journey";
import { useWidth } from "./useSize";

type Props = { journey: Journey; yearIndex: number };

const SPRING = { type: "spring", stiffness: 60, damping: 16 } as const;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// The word's path through the company it kept. Landmarks are fixed; the word
// moves. x runs from where it was to where it went.
export function Constellation({ journey, yearIndex }: Props) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const small = W < 640;
  const wide = W >= 1000;
  const H = small ? 470 : wide ? 660 : 580;
  const padX = small ? 50 : wide ? 150 : 110;
  const heroSize = small ? 30 : wide ? 56 : 44;
  const labMax = small ? 16 : wide ? 25 : 21;
  const labMin = small ? 12.5 : wide ? 17 : 15;

  const layout = useMemo(() => {
    if (!W) return null;
    // x: old -> new, stretched to the full width. y: the word travels a
    // central corridor kept clear for its own name; its neighbours sit in a
    // band above and a band below, keeping their projected order.
    const wander = small ? 18 : 28;
    const mid = H / 2 + (small ? 8 : 14);
    const bandTop = small ? 20 : 30;
    const bandBottom = H - (small ? 46 : 56);
    const upperEnd = mid - wander - heroSize - (small ? 22 : 30);
    const lowerStart = mid + wander + (small ? 26 : 34);

    const allX = [...journey.landmarks.map((l) => l.x), ...journey.path.map((p) => p.x)];
    const x0 = Math.min(...allX);
    const x1 = Math.max(...allX);
    const px = (x: number) => padX + ((x - x0) / Math.max(x1 - x0, 1e-6)) * (W - padX * 2);

    const slot = new Map<string, { upper: boolean; y: number }>();
    for (const role of ["left", "joined", "stayed"] as const) {
      const g = journey.landmarks.filter((l) => l.role === role).sort((p, q) => p.y - q.y);
      const half = Math.ceil(g.length / 2);
      g.forEach((l, i) => {
        const upper = i < half;
        const n = upper ? half : g.length - half;
        const t = n > 1 ? (upper ? i : i - half) / (n - 1) : 0.5;
        slot.set(l.w, {
          upper,
          y: upper ? bandTop + t * (upperEnd - bandTop) : lowerStart + t * (bandBottom - lowerStart),
        });
      });
    }
    const lw = (w: string) => w.length * labMax * 0.46 + 26;
    const marks = journey.landmarks.map((l) => {
      const sx = px(l.x);
      const flip = sx > W * 0.72;
      const s = slot.get(l.w) ?? { upper: true, y: bandTop };
      return {
        ...l,
        sx,
        sy: s.y,
        upper: s.upper,
        flip,
        x0: flip ? sx - lw(l.w) : sx - 8,
        x1: flip ? sx + 8 : sx + lw(l.w),
      };
    });
    const minY = small ? 20 : wide ? 30 : 26;
    for (let it = 0; it < 120; it++) {
      for (let i = 0; i < marks.length; i++)
        for (let j = i + 1; j < marks.length; j++) {
          const a = marks[i];
          const b = marks[j];
          const dy = b.sy - a.sy;
          if (a.x0 < b.x1 && b.x0 < a.x1 && Math.abs(dy) < minY) {
            const push = (minY - Math.abs(dy)) / 2 + 0.5;
            const dir = dy >= 0 ? 1 : -1;
            a.sy -= dir * push;
            b.sy += dir * push;
          }
        }
      for (const m of marks)
        m.sy = m.upper ? clamp(m.sy, bandTop - 8, upperEnd + 6) : clamp(m.sy, lowerStart - 6, bandBottom + 8);
    }
    const path = journey.path.map((p) => [px(p.x), mid + p.y * wander] as [number, number]);

    // Year ticks along the path, skipping any that would sit on top of the last.
    const ticks: number[] = [];
    const gap = small ? 26 : 38;
    path.forEach((p, i) => {
      if (ticks.every((t) => Math.abs(path[t][0] - p[0]) > gap)) ticks.push(i);
    });

    const centroid = (role: "left" | "joined") => {
      const g = marks.filter((m) => m.role === role);
      return g.length ? g.reduce((a, m) => a + m.sx, 0) / g.length : null;
    };
    return { marks, path, ticks, mid, cxLeft: centroid("left"), cxJoined: centroid("joined") };
  }, [W, H, padX, small, wide, heroSize, labMax, journey]);

  const gen = useMemo(() => line().curve(curveCatmullRom.alpha(0.5)), []);

  if (!layout) return <div ref={ref} style={{ height: H }} />;
  const { marks, path, ticks, mid, cxLeft, cxJoined } = layout;
  const here = path[yearIndex];
  const walked = gen(path.slice(0, yearIndex + 1)) ?? "";
  const whole = gen(path) ?? "";
  const strength = (sim: number) => clamp((sim - 0.1) / 0.5, 0, 1);
  const nearest = [...marks].sort((a, b) => b.sims[yearIndex] - a.sims[yearIndex]).slice(0, 3);
  const near = new Set(nearest.map((m) => m.w));
  const moved = journey.kind !== "steady";
  const ny = journey.years.length;

  // How much the word belongs to each side this year: lights the territories.
  const pull = (role: "left" | "joined") => {
    const g = marks.filter((m) => m.role === role);
    return g.length ? g.reduce((a, m) => a + strength(m.sims[yearIndex]), 0) / g.length : 0;
  };
  const heroW = journey.word.length * heroSize * 0.45 + (small ? 44 : 60);
  const heroX = clamp(here[0], Math.min(heroW / 2 - 6, W / 2), Math.max(W - heroW / 2 + 6, W / 2));
  const yy = (y: number) => `’${String(y).slice(2)}`;
  const span = (a: number, b: number) =>
    a === b ? `${journey.years[a]}` : `${journey.years[a]}–${String(journey.years[b]).slice(2)}`;

  return (
    <div ref={ref} className="relative select-none" style={{ height: H }}>
      {/* the year, written across the sky */}
      <div
        aria-hidden
        className="absolute inset-0 grid place-items-center pointer-events-none font-display tabular-nums leading-none"
        style={{ fontSize: Math.min(W * 0.36, H * 0.72), color: "rgba(232,230,224,0.04)", letterSpacing: "-0.03em" }}
      >
        {journey.years[yearIndex]}
      </div>

      <svg
        width={W}
        height={H}
        className="absolute inset-0 overflow-visible"
        role="img"
        aria-label={`Path of ${journey.word} between its neighbours, ${journey.years[0]} to ${journey.years[ny - 1]}. Showing ${journey.years[yearIndex]}; closest: ${nearest.map((m) => m.w).join(", ")}.`}
      >
        <defs>
          <radialGradient id="cg-halo">
            <stop offset="0%" stopColor={HERO_INK} stopOpacity="0.6" />
            <stop offset="45%" stopColor={HERO_INK} stopOpacity="0.14" />
            <stop offset="100%" stopColor={HERO_INK} stopOpacity="0" />
          </radialGradient>
          {(["left", "joined", "stayed"] as const).map((r) => (
            <radialGradient key={r} id={`cg-zone-${r}`}>
              <stop offset="0%" stopColor={ROLE_INK[r]} stopOpacity="0.3" />
              <stop offset="100%" stopColor={ROLE_INK[r]} stopOpacity="0" />
            </radialGradient>
          ))}
          <filter id="cg-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>

        {/* the two territories: each glows while the word lives there */}
        {moved && cxLeft !== null && (
          <ellipse cx={cxLeft} cy={mid} rx={W * 0.3} ry={H * 0.62} fill="url(#cg-zone-left)" style={{ opacity: 0.12 + 0.88 * pull("left"), transition: "opacity 0.9s ease" }} />
        )}
        {moved && cxJoined !== null && (
          <ellipse cx={cxJoined} cy={mid} rx={W * 0.3} ry={H * 0.62} fill="url(#cg-zone-joined)" style={{ opacity: 0.12 + 0.88 * pull("joined"), transition: "opacity 0.9s ease" }} />
        )}

        {/* threads to the three closest words this year */}
        {nearest.map((m) => (
          <motion.line
            key={m.w}
            animate={{ x1: here[0], y1: here[1], x2: m.sx, y2: m.sy }}
            transition={SPRING}
            stroke={ROLE_INK[m.role]}
            strokeOpacity={0.6}
            strokeWidth={1.25}
          />
        ))}

        {/* the whole path, faint; the part already travelled, bright */}
        <path d={whole} fill="none" stroke={HERO_INK} strokeOpacity={0.22} strokeWidth={1.5} strokeDasharray="2 6" strokeLinecap="round" />
        <path d={walked} fill="none" stroke={HERO_INK} strokeOpacity={0.55} strokeWidth={small ? 6 : 9} filter="url(#cg-glow)" />
        <path d={walked} fill="none" stroke={HERO_INK} strokeWidth={small ? 2 : 2.75} strokeLinecap="round" />
        {path.map((p, i) => (
          <g key={i} opacity={i <= yearIndex ? 1 : 0.4}>
            <circle cx={p[0]} cy={p[1]} r={journey.rare[i] ? 2.5 : small ? 3 : 4} fill={journey.rare[i] ? "#07080c" : HERO_INK} stroke={HERO_INK} strokeWidth={1.25} />
            {ticks.includes(i) && i !== yearIndex && (
              <text x={p[0]} y={p[1] + (small ? 19 : 24)} textAnchor="middle" className="font-mono" fontSize={small ? 10 : 11.5} fill="rgba(232,230,224,0.6)">
                {yy(journey.years[i])}
              </text>
            )}
          </g>
        ))}

        {/* landmarks: the closer the word is this year, the larger they burn */}
        {marks.map((m) => {
          const s = strength(m.sims[yearIndex]);
          const on = near.has(m.w);
          const r = (small ? 3 : 4) + (small ? 3 : 4.5) * s;
          return (
            <g key={m.w}>
              <motion.circle cx={m.sx} cy={m.sy} initial={false} animate={{ r: r * 3.2, opacity: on ? 0.22 : 0.08 * s }} transition={{ duration: 0.6 }} fill={ROLE_INK[m.role]} />
              <motion.circle cx={m.sx} cy={m.sy} initial={false} animate={{ r, opacity: 0.4 + 0.6 * s }} transition={{ duration: 0.6 }} fill={ROLE_INK[m.role]} />
              {on && <circle cx={m.sx} cy={m.sy} r={r + 5} fill="none" stroke={ROLE_INK[m.role]} strokeOpacity={0.7} strokeWidth={1.25} />}
            </g>
          );
        })}

        {/* the word itself */}
        <motion.circle animate={{ cx: here[0], cy: here[1] }} transition={SPRING} r={small ? 44 : 70} fill="url(#cg-halo)" />
        <motion.g animate={{ x: here[0], y: here[1] }} transition={SPRING}>
          <circle className="cg-pulse" r={small ? 9 : 12} fill="none" stroke={HERO_INK} strokeWidth={1} />
          <circle r={small ? 7 : 9.5} fill={HERO_INK} stroke="#07080c" strokeWidth={2.5} />
        </motion.g>
      </svg>

      {/* labels are HTML so they stay crisp and clickable */}
      {marks.map((m) => {
        const s = strength(m.sims[yearIndex]);
        const on = near.has(m.w);
        const off = (small ? 10 : 14) + (on ? 4 : 0);
        return (
          <Link
            key={m.w}
            href={`/w/${encodeURIComponent(m.w)}`}
            className="absolute font-display whitespace-nowrap leading-none -translate-y-1/2 rounded-sm hover:!text-foreground hover:underline underline-offset-4 decoration-1"
            style={{
              left: m.flip ? undefined : m.sx + off,
              right: m.flip ? W - m.sx + off : undefined,
              top: m.sy - 1,
              fontSize: labMin + (labMax - labMin) * s,
              color: `rgba(232,230,224,${0.5 + 0.5 * s})`,
              textShadow: "0 0 10px #07080c, 0 0 3px #07080c",
              transition: "font-size 0.6s ease, color 0.6s ease",
            }}
          >
            {m.w}
          </Link>
        );
      })}
      <motion.div
        className="absolute pointer-events-none font-display leading-none"
        animate={{ left: heroX, top: here[1] }}
        transition={SPRING}
        style={{ fontSize: heroSize }}
      >
        <span
          className="absolute -translate-x-1/2 whitespace-nowrap"
          style={{ top: -(heroSize + (small ? 18 : 26)), textShadow: "0 2px 22px #07080c, 0 0 8px #07080c, 0 0 2px #07080c" }}
        >
          {journey.word}
          <span className="font-mono text-accent align-top ml-2 tabular-nums" style={{ fontSize: small ? 11 : 14 }}>
            {journey.years[yearIndex]}
          </span>
        </span>
      </motion.div>

      {moved && (
        <div className="absolute inset-x-0 bottom-0 flex justify-between gap-4 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-foreground/60">
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: ROLE_INK.left }} />
            <span>
              where it was
              {journey.kind === "flip" && <span className="hidden sm:inline text-foreground/40"> · {span(0, journey.split - 1)}</span>}
            </span>
          </span>
          <span className="flex items-center gap-2 text-right">
            <span>
              where it went
              {journey.kind === "flip" && <span className="hidden sm:inline text-foreground/40"> · {span(journey.split, ny - 1)}</span>}
            </span>
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: ROLE_INK.joined }} />
          </span>
        </div>
      )}
    </div>
  );
}
