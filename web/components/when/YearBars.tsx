"use client";

import { useState } from "react";

type Props = {
  years: number[];
  values: number[];
  /** Bar colour per year. */
  ink: (yi: number) => string;
  height: number;
  format: (v: number) => string;
  /** A level to rule across the plot, with its caption. */
  rule?: { value: number; label: string };
  /** Shown above the plot while no bar is hovered. Omit for a bare strip. */
  idle?: React.ReactNode;
  /** Called with the hovered year index, for a readout drawn elsewhere. */
  onHover?: (yi: number | null) => void;
  title: string;
};

/** Twelve bars, one per year, from zero. Hover or touch a bar to read it. */
export function YearBars({ years, values, ink, height, format, rule, idle, onHover, title }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...values, rule?.value ?? 0) || 1;
  const set = (i: number | null) => {
    setHover(i);
    onHover?.(i);
  };
  const pick = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) / r.width) * years.length);
    set(Math.max(0, Math.min(years.length - 1, i)));
  };
  const bare = idle === undefined;
  return (
    <div>
      {!bare && (
        <div className="h-5 font-mono text-xs text-foreground/60 tabular-nums truncate">
          {hover === null ? (
            idle
          ) : (
            <>
              <span className="text-foreground/90">{years[hover]}</span> · {format(values[hover])}
            </>
          )}
        </div>
      )}
      <div
        role="img"
        aria-label={`${title}: ${years.map((y, i) => `${y} ${format(values[i])}`).join(", ")}`}
        className={`relative flex items-end touch-pan-y select-none ${bare ? "gap-px" : `gap-[3px] sm:gap-1.5 ${rule ? "mt-6" : "mt-2"}`}`}
        style={{ height }}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => set(null)}
      >
        {values.map((v, i) => (
          <div key={i} className="flex-1 h-full flex items-end">
            <div
              className={bare ? "w-full rounded-[1px]" : "w-full rounded-t-[3px]"}
              style={{
                height: `${Math.max((v / max) * 100, v > 0 ? 1.5 : 0)}%`,
                background: ink(i),
                opacity: hover === null || hover === i ? 1 : 0.45,
              }}
            />
          </div>
        ))}
        {rule && (
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-foreground/35"
            style={{ bottom: `${(rule.value / max) * 100}%` }}
          >
            <span className="absolute left-0 -top-4 font-mono text-[10px] text-foreground/55">{rule.label}</span>
          </div>
        )}
      </div>
      {!bare && (
        <div className="mt-1.5 border-t border-foreground/15 pt-1 flex justify-between font-mono text-[10px] text-foreground/45">
          <span>{years[0]}</span>
          <span>{years[years.length - 1]}</span>
        </div>
      )}
    </div>
  );
}
