"use client";

import { useState } from "react";
import type { Journey } from "@/lib/journey";

// Year-by-year agreement of the word with itself. One bright square: one
// meaning. Two bright blocks: two meanings, and the seam is the flip.
export function Fingerprint({ journey, yearIndex }: { journey: Journey; yearIndex: number }) {
  const [hover, setHover] = useState<[number, number] | null>(null);
  const S = journey.selfSim;
  const n = S.length;
  const flat = S.flatMap((r, i) => r.filter((_, j) => j !== i));
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  const shade = (v: number) => 0.06 + 0.94 * Math.pow((v - lo) / Math.max(hi - lo, 1e-6), 1.4);
  const yy = (y: number) => `’${String(y).slice(2)}`;

  return (
    <div>
      <div
        className="grid gap-[2px] w-full max-w-[420px]"
        style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
        onMouseLeave={() => setHover(null)}
      >
        {S.map((row, i) =>
          row.map((v, j) => (
            <div
              key={`${i}-${j}`}
              onMouseEnter={() => setHover([i, j])}
              className="aspect-square rounded-[3px]"
              style={{
                background: i === j ? "rgba(232,230,224,0.10)" : `rgba(244,184,96,${shade(v)})`,
                outline:
                  hover && hover[0] === i && hover[1] === j
                    ? "1.5px solid #e8e6e0"
                    : i === yearIndex || j === yearIndex
                      ? "1px solid rgba(232,230,224,0.22)"
                      : "none",
              }}
            />
          )),
        )}
      </div>
      <div className="flex justify-between max-w-[420px] mt-1.5 font-mono text-[10px] text-muted">
        <span>{yy(journey.years[0])}</span>
        <span>{yy(journey.years[n - 1])}</span>
      </div>
      <div className="mt-2 h-4 font-mono text-[11px] text-foreground/70">
        {hover && hover[0] !== hover[1]
          ? `${journey.years[hover[0]]} vs ${journey.years[hover[1]]} · similarity ${S[hover[0]][hover[1]].toFixed(2)}`
          : `darker = less alike · range ${lo.toFixed(2)}–${hi.toFixed(2)}`}
      </div>
    </div>
  );
}
