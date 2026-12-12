"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { line, curveCatmullRom } from "d3";
import { useMemo } from "react";
import { HERO_INK, ROLE_INK, type Journey } from "@/lib/journey";
import { useWidth } from "./useSize";

type Props = { journey: Journey; yearIndex: number };

// The word's path through the company it kept. Landmarks are fixed; the word
// moves. x runs from where it was to where it went.
export function Constellation({ journey, yearIndex }: Props) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const small = W < 640;
  const H = small ? 420 : 540;
  const padX = small ? 54 : 110;
  const padY = small ? 46 : 60;

  const layout = useMemo(() => {
    if (!W) return null;
    // x: old -> new, stretched to the full width. y: the word travels a
    // central corridor; its neighbours sit above and below it, keeping their
    // projected order, so every name has room.
    const allX = [...journey.landmarks.map((l) => l.x), ...journey.path.map((p) => p.x)];
    const x0 = Math.min(...allX);
    const x1 = Math.max(...allX);
    const px = (x: number) => padX + ((x - x0) / Math.max(x1 - x0, 1e-6)) * (W - padX * 2);
    const py = (y: number) => padY + ((y + 1) / 2) * (H - padY * 2);
    const slot = new Map<string, number>();
    for (const role of ["left", "joined", "stayed"] as const) {
      const g = journey.landmarks.filter((l) => l.role === role).sort((p, q) => p.y - q.y);
      const half = Math.ceil(g.length / 2);
      g.forEach((l, i) => {
        const upper = i < half;
        const n = upper ? half : g.length - half;
        const t = n > 1 ? (upper ? i : i - half) / (n - 1) : 0.5;
        slot.set(l.w, upper ? -0.95 + 0.6 * t : 0.35 + 0.6 * t);
      });
    }
    const lw = (w: string) => w.length * (small ? 6.4 : 7.6) + 22;
    const marks = journey.landmarks.map((l) => {
      const sx = px(l.x);
      const flip = sx > W * 0.72;
      return {
        ...l,
        sx,
        sy: py(slot.get(l.w) ?? 0),
        flip,
        x0: flip ? sx - lw(l.w) : sx - 6,
        x1: flip ? sx + 6 : sx + lw(l.w),
      };
    });
    const minY = small ? 17 : 22;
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
      for (const m of marks) m.sy = Math.min(H - 30, Math.max(18, m.sy));
    }
    const path = journey.path.map((p) => [px(p.x), py(p.y * 0.2)] as [number, number]);
    return { marks, path };
  }, [W, H, padX, padY, small, journey]);

  const gen = useMemo(() => line().curve(curveCatmullRom.alpha(0.5)), []);

  if (!layout) return <div ref={ref} style={{ height: H }} />;
  const { marks, path } = layout;
  const here = path[yearIndex];
  const walked = gen(path.slice(0, yearIndex + 1)) ?? "";
  const whole = gen(path) ?? "";
  const nearest = [...marks].sort((a, b) => b.sims[yearIndex] - a.sims[yearIndex]).slice(0, 3);
  const near = new Set(nearest.map((m) => m.w));
  const moved = journey.kind !== "steady";

  return (
    <div ref={ref} className="relative select-none" style={{ height: H }}>
      <svg width={W} height={H} className="absolute inset-0 overflow-visible">
        <defs>
          <radialGradient id="cg-halo">
            <stop offset="0%" stopColor={HERO_INK} stopOpacity="0.55" />
            <stop offset="100%" stopColor={HERO_INK} stopOpacity="0" />
          </radialGradient>
          <filter id="cg-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>

        {/* threads to the three closest words this year */}
        {nearest.map((m) => (
          <motion.line
            key={m.w}
            animate={{ x1: here[0], y1: here[1], x2: m.sx, y2: m.sy }}
            transition={{ type: "spring", stiffness: 60, damping: 16 }}
            stroke={ROLE_INK[m.role]}
            strokeOpacity={0.45}
            strokeWidth={1}
          />
        ))}

        {/* the whole path, faint; the part already travelled, bright */}
        <path d={whole} fill="none" stroke={HERO_INK} strokeOpacity={0.16} strokeWidth={1.5} strokeDasharray="2 5" />
        <path d={walked} fill="none" stroke={HERO_INK} strokeOpacity={0.5} strokeWidth={5} filter="url(#cg-glow)" />
        <path d={walked} fill="none" stroke={HERO_INK} strokeWidth={2} strokeLinecap="round" />
        {path.map((p, i) => (
          <g key={i} opacity={i <= yearIndex ? 1 : 0.35}>
            <circle cx={p[0]} cy={p[1]} r={journey.rare[i] ? 2 : 3} fill={journey.rare[i] ? "none" : HERO_INK} stroke={HERO_INK} strokeWidth={1} />
            {(i === 0 || i === path.length - 1) && i !== yearIndex && (
              <text x={p[0]} y={p[1] - 10} textAnchor="middle" className="font-mono" fontSize={10} fill="rgba(232,230,224,0.55)">
                {journey.years[i]}
              </text>
            )}
          </g>
        ))}

        {/* landmarks */}
        {marks.map((m) => {
          const s = Math.max(0, Math.min(1, (m.sims[yearIndex] - 0.1) / 0.5));
          const on = near.has(m.w);
          return (
            <g key={m.w}>
              <circle cx={m.sx} cy={m.sy} r={on ? 5 : 4} fill={ROLE_INK[m.role]} opacity={0.35 + 0.65 * s} />
              {on && <circle cx={m.sx} cy={m.sy} r={9} fill="none" stroke={ROLE_INK[m.role]} strokeOpacity={0.5} />}
            </g>
          );
        })}

        {/* the word itself */}
        <motion.circle
          animate={{ cx: here[0], cy: here[1] }}
          transition={{ type: "spring", stiffness: 60, damping: 16 }}
          r={34}
          fill="url(#cg-halo)"
        />
        <motion.circle
          animate={{ cx: here[0], cy: here[1] }}
          transition={{ type: "spring", stiffness: 60, damping: 16 }}
          r={7}
          fill={HERO_INK}
          stroke="#07080c"
          strokeWidth={2}
        />
      </svg>

      {/* labels are HTML so they stay crisp and clickable */}
      {marks.map((m) => {
        const s = Math.max(0, Math.min(1, (m.sims[yearIndex] - 0.1) / 0.5));
        const rightSide = m.flip;
        return (
          <Link
            key={m.w}
            href={`/w/${encodeURIComponent(m.w)}`}
            className="absolute font-mono whitespace-nowrap hover:text-foreground hover:underline underline-offset-4 transition-colors"
            style={{
              left: rightSide ? undefined : m.sx + 10,
              right: rightSide ? W - m.sx + 10 : undefined,
              top: m.sy - (small ? 7 : 9),
              fontSize: small ? 11 : 13,
              color: `rgba(232,230,224,${0.4 + 0.6 * s})`,
            }}
          >
            {m.w}
          </Link>
        );
      })}
      <motion.div
        className="absolute pointer-events-none font-display leading-none"
        animate={{ left: here[0], top: here[1] }}
        transition={{ type: "spring", stiffness: 60, damping: 16 }}
        style={{ fontSize: small ? 26 : 38 }}
      >
        <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ top: small ? -44 : -58, textShadow: "0 2px 18px #07080c, 0 0 6px #07080c" }}>
          {journey.word}
          <span className="font-mono text-accent align-top ml-2" style={{ fontSize: small ? 10 : 12 }}>
            {journey.years[yearIndex]}
          </span>
        </span>
      </motion.div>

      {moved && (
        <>
          <div className="absolute left-0 bottom-0 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
            ← where it was
          </div>
          <div className="absolute right-0 bottom-0 font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
            where it went →
          </div>
        </>
      )}
    </div>
  );
}
