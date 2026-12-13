"use client";

import Link from "next/link";
import { useWidth } from "@/components/journey/useSize";
import { BLUE, GOLD, GREY, PINK } from "./util";

type Stayed = { w: string; sense: string; same: number; then: string[]; now: string[] };
type Moved = { w: string; same: number };

/** Dots along one axis, stacked where they would overlap. */
function swarm(items: { w: string; v: number }[], x: (v: number) => number, r: number) {
  const placed: { w: string; v: number; cx: number; level: number }[] = [];
  for (const it of [...items].sort((a, b) => a.v - b.v)) {
    const cx = x(it.v);
    let level = 0;
    while (placed.some((p) => p.level === level && Math.abs(p.cx - cx) < 2 * r + 1)) level++;
    placed.push({ ...it, cx, level });
  }
  return placed;
}

/** Where the unmoved words sit on the scale, against the words from "captured". */
export function Scale({ stayed, moved, median }: { stayed: Stayed[]; moved: Moved[]; median: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const padX = 14;
  const r = w < 520 ? 4 : 5;
  const x = (v: number) => padX + v * Math.max(w - 2 * padX, 1);
  const a = swarm(stayed.map((s) => ({ w: s.w, v: s.same })), x, r);
  const b = swarm(moved.map((s) => ({ w: s.w, v: s.same })), x, r);
  const step = 2 * r + 2;
  const la = Math.max(...a.map((p) => p.level)) + 1;
  const lb = Math.max(...b.map((p) => p.level)) + 1;
  const top = 34;
  const baseA = top + la * step; // lane of the unmoved words
  const baseB = baseA + 30 + lb * step;
  const H = baseB + 30;
  const lo = Math.min(...moved.map((m) => m.same));
  const hi = Math.max(...moved.map((m) => m.same));
  return (
    <div ref={ref} style={{ height: H }}>
      {w > 0 && (
        <svg
          width={w}
          height={H}
          role="img"
          aria-label={`Similarity between each word's 2014–16 and 2023–25 positions, from 0 to 1. The ${stayed.length} unmoved words: ${stayed.map((s) => `${s.w} ${s.same}`).join(", ")}. The ${moved.length} captured words range from ${lo} to ${hi}. The typical common word is at ${median}.`}
          className="block"
        >
          {(w < 520 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((g) => (
            <g key={g}>
              <line x1={x(g)} x2={x(g)} y1={top - 6} y2={baseB + 6} stroke="rgba(232,230,224,0.07)" />
              <text x={x(g)} y={H - 6} textAnchor={g === 0 ? "start" : g === 1 ? "end" : "middle"} className="fill-foreground/45 font-mono" fontSize={10}>
                {g === 0 ? (w < 520 ? "0" : "0  nothing in common") : g === 1 ? (w < 520 ? "1" : "identical  1") : g}
              </text>
            </g>
          ))}
          <line x1={x(median)} x2={x(median)} y1={14} y2={baseB + 6} stroke="rgba(232,230,224,0.45)" strokeDasharray="2 3" />
          <text x={x(median) - 6} y={12} textAnchor="end" className="fill-foreground/70 font-mono" fontSize={11}>
            the typical common word, {median.toFixed(2)}
          </text>
          <line x1={padX} x2={w - padX} y1={baseA + r + 3} y2={baseA + r + 3} stroke="rgba(232,230,224,0.16)" />
          <line x1={padX} x2={w - padX} y1={baseB + r + 3} y2={baseB + r + 3} stroke="rgba(232,230,224,0.16)" />
          <text x={padX} y={baseA - 6} className="fill-foreground/85 font-mono" fontSize={11}>
            the {stayed.length} words below
          </text>
          <text x={padX} y={baseB - lb * step + step - 8} className="fill-foreground/60 font-mono" fontSize={11}>
            the {moved.length} captured words from 02
          </text>
          {a.map((p) => (
            <circle key={p.w} cx={p.cx} cy={baseA - p.level * step} r={r} fill={GOLD} stroke="#07080c" strokeWidth={1.5} />
          ))}
          {b.map((p) => (
            <circle key={p.w} cx={p.cx} cy={baseB - p.level * step} r={r} fill={GREY} stroke="#07080c" strokeWidth={1.5} />
          ))}
        </svg>
      )}
    </div>
  );
}

const ROWH = 26;

/** Two neighbour lists side by side; a line joins every word that is in both. */
function Pair({ then, now, y0, y1 }: { then: string[]; now: string[]; y0: number; y1: number }) {
  const n = Math.max(then.length, now.length);
  const kept = new Set(then.filter((w) => now.includes(w)));
  const mid = (i: number) => i * ROWH + ROWH / 2;
  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_minmax(0,1fr)] font-mono text-[10px] uppercase tracking-[0.14em] text-foreground/45">
        <div className="text-right">beside it, {y0}</div>
        <div />
        <div>{y1}</div>
      </div>
      <div className="mt-1.5 grid grid-cols-[minmax(0,1fr)_3.5rem_minmax(0,1fr)] font-mono text-[13px] sm:text-sm" style={{ height: n * ROWH }}>
        <ul className="text-right">
          {then.map((w) => (
            <li key={w} className={`truncate ${kept.has(w) ? "text-foreground/90" : "text-foreground/45"}`} style={{ height: ROWH, lineHeight: `${ROWH}px` }}>
              {w}
              {!kept.has(w) && <span className="inline-block w-1.5 h-1.5 rounded-full ml-2 align-middle" style={{ background: PINK }} />}
            </li>
          ))}
        </ul>
        <svg viewBox={`0 0 56 ${n * ROWH}`} preserveAspectRatio="none" className="w-full h-full" aria-hidden>
          {then.map((w, i) =>
            kept.has(w) ? (
              <line key={w} x1={6} x2={50} y1={mid(i)} y2={mid(now.indexOf(w))} stroke="rgba(232,230,224,0.55)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
            ) : null,
          )}
        </svg>
        <ul>
          {now.map((w) => (
            <li key={w} className={`truncate ${kept.has(w) ? "text-foreground/90" : "text-foreground/45"}`} style={{ height: ROWH, lineHeight: `${ROWH}px` }}>
              {!kept.has(w) && <span className="inline-block w-1.5 h-1.5 rounded-full mr-2 align-middle" style={{ background: BLUE }} />}
              {w}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function Unmoved({ stayed, median, y0, y1 }: { stayed: Stayed[]; median: number; y0: number; y1: number }) {
  return (
    <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
      {stayed.map((s) => {
        const kept = s.then.filter((w) => s.now.includes(w)).length;
        return (
          <div key={s.w} className="panel p-5 sm:p-6">
            <div className="flex items-baseline justify-between gap-4">
              <Link href={`/w/${encodeURIComponent(s.w)}`} className="font-display text-4xl sm:text-5xl leading-none hover:text-accent transition-colors truncate">
                {s.w}
              </Link>
              <div className="font-mono text-sm text-foreground/90 tabular-nums shrink-0">{s.same.toFixed(2)}</div>
            </div>
            <div className="mt-2 font-mono text-xs text-foreground/50">not yet: {s.sense}</div>
            {/* similarity on a 0–1 scale, with the typical word marked */}
            <div className="relative mt-4 h-1.5 rounded-full bg-white/[0.07]" role="img" aria-label={`Similarity ${s.same} on a scale of 0 to 1; the typical common word is at ${median}`}>
              <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${s.same * 100}%`, background: GOLD }} />
              <div className="absolute -top-1 -bottom-1 w-px bg-foreground/70" style={{ left: `${median * 100}%` }} />
            </div>
            <div className="mt-5">
              <Pair then={s.then} now={s.now} y0={y0} y1={y1} />
            </div>
            <div className="mt-3 font-mono text-[11px] text-foreground/45">
              {kept} of {s.then.length} nearest neighbours the same
            </div>
          </div>
        );
      })}
    </div>
  );
}
