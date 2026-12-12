"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import feed from "@/lib/feed.json";
import { ROLE_INK } from "@/lib/journey";

const PICKS = ["zoom", "token", "lockdown", "gig", "testament", "alexa", "mask", "wallet", "floyd", "telegram"];
const YEARS = Array.from({ length: 12 }, (_, i) => 2014 + i);
const TICK_MS = 380;
const HOLD_TICKS = 5;

type Item = { w: string; year: number; from: string[]; to: string[] };
const ITEMS: Item[] = PICKS.flatMap((w) => {
  for (const y of feed.years) {
    const hit = y.words.find((x) => x.w === w);
    if (hit) return [{ w, year: y.year, from: hit.from.slice(0, 3), to: hit.to.slice(0, 3) }];
  }
  return [];
});

// One flip at a time, played as a clock: the old company fades as the year
// passes the flip, the new company lights up.
export function FlipShowcase() {
  const [idx, setIdx] = useState(0);
  const [tick, setTick] = useState(0);
  const item = ITEMS[idx % ITEMS.length];

  useEffect(() => {
    // Reduced motion: no year-by-year clock. Show each flip finished, and
    // change the word at a slow, steady pace.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = window.setTimeout(() => {
        setTick(YEARS.length - 1);
        if (tick >= YEARS.length - 1) setIdx((i) => (i + 1) % ITEMS.length);
      }, tick >= YEARS.length - 1 ? 6000 : 0);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => {
      if (tick >= YEARS.length - 1 + HOLD_TICKS) {
        setTick(0);
        setIdx((i) => (i + 1) % ITEMS.length);
      } else setTick(tick + 1);
    }, TICK_MS);
    return () => window.clearTimeout(t);
  }, [tick]);

  if (!item) return null;
  const year = YEARS[Math.min(tick, YEARS.length - 1)];
  const after = year >= item.year;

  const side = (ws: string[], on: boolean, role: "left" | "joined", align: string) => (
    <div className={`flex flex-col gap-1.5 sm:gap-2 ${align}`}>
      {ws.map((w, i) => (
        <motion.span
          key={w}
          animate={{ opacity: on ? 1 : 0.22, x: on ? 0 : role === "left" ? -6 : 6 }}
          transition={{ duration: 0.5, delay: i * 0.06 }}
          className="font-mono text-xs sm:text-base lg:text-lg flex items-center gap-2"
          style={{ flexDirection: role === "left" ? "row-reverse" : "row" }}
        >
          <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0" style={{ background: ROLE_INK[role] }} />
          {w}
        </motion.span>
      ))}
    </div>
  );

  return (
    <Link href={`/w/${item.w}`} className="group stage block w-full max-w-4xl mx-auto px-4 sm:px-10 pt-6 sm:pt-8 pb-5 sm:pb-7 text-foreground hover:border-accent/40 transition-colors" aria-label={`Follow ${item.w}`}>
      <AnimatePresence mode="wait">
        <motion.div
          key={item.w}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.35 }}
          className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-10 min-h-[92px] sm:min-h-[112px]"
        >
          {side(item.from, !after, "left", "items-end text-right")}
          <div className="text-center">
            <div className="font-display text-[44px] sm:text-7xl lg:text-8xl leading-none group-hover:text-accent transition-colors">
              {item.w}
            </div>
            <div className="mt-2 sm:mt-3 font-mono text-xs sm:text-sm tabular-nums" style={{ color: after ? ROLE_INK.joined : ROLE_INK.left }}>
              {year}
            </div>
          </div>
          {side(item.to, after, "joined", "items-start text-left")}
        </motion.div>
      </AnimatePresence>
      <div className="mt-5 sm:mt-6 flex justify-center gap-[3px] sm:gap-1">
        {YEARS.map((y) => (
          <span
            key={y}
            className="h-[3px] w-4 sm:w-8 lg:w-10 rounded-full transition-colors duration-300"
            style={{
              background:
                y > year ? "rgba(232,230,224,0.12)" : y >= item.year ? ROLE_INK.joined : ROLE_INK.left,
            }}
          />
        ))}
      </div>
    </Link>
  );
}
