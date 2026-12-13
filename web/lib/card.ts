// A word's journey boiled down to what fits on a share card: one verdict, the
// company it left and joined, and twelve bars. Pure, so the social-image route
// (server) and the share control on the word page (browser) say the same thing.

import type { Journey } from "./journey";
import feed from "./feed.json";

export const SITE_URL = "https://worddrift.xyz";

export type Tone = "before" | "after" | "steady" | "past" | "absent";

export type CardSummary = {
  word: string;
  verdict: string; // "flipped in 2020"
  from: string[]; // company it left
  to: string[]; // company it joined
  beside: string[]; // company it kept, when it did not move
  years: number[]; // the whole period
  level: number[]; // per year, 0..1: how often it was used
  tone: Tone[];
  splitYear: number | null;
  line: string; // one sentence to share
};

const names = (j: Journey, role: "left" | "joined" | "stayed", n = 3) =>
  j.landmarks.filter((l) => l.role === role).slice(0, n).map((l) => l.w);

function and(ws: string[]): string {
  if (ws.length <= 1) return ws.join("");
  return `${ws.slice(0, -1).join(", ")} and ${ws[ws.length - 1]}`;
}

export function summarize(j: Journey): CardSummary {
  const y0 = j.years[0];
  const y1 = j.years[j.years.length - 1];
  const moved = j.kind !== "steady";
  const from = moved ? names(j, "left") : [];
  const to = moved ? names(j, "joined") : [];
  const shows = from.length > 0 || to.length > 0;
  const beside = shows ? [] : names(j, "stayed");
  const flipped = j.kind === "flip" && shows;
  const splitYear = flipped ? j.years[j.split] : null;

  // A word can keep its meaning and still be the story: say so when its use
  // multiplied or collapsed (first three years against the last three).
  const span = Math.min(3, Math.max(1, Math.floor(j.counts.length / 2)));
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const ratio = mean(j.counts.slice(-span)) / Math.max(mean(j.counts.slice(0, span)), 1);
  const times = (r: number) => `${r >= 10 ? Math.round(r) : r.toFixed(1)}×`;
  const freq = ratio >= 2 ? `${times(ratio)} more common` : ratio <= 0.5 ? `${times(1 / ratio)} rarer` : null;

  const verdict = j.arrived
    ? `arrived in ${j.arrived}`
    : j.faded
      ? `faded after ${j.faded}`
      : flipped
        ? `flipped in ${splitYear}`
        : j.kind === "drift" && shows
          ? "drifted slowly"
          : freq
            ? `${freq}, same meaning`
            : `steady since ${y0}`;

  const q = `“${j.word}”`;
  let line: string;
  if (flipped && from.length && to.length) line = `${q} left ${from[0]} for ${to[0]} in ${splitYear}.`;
  else if (flipped) line = to.length ? `${q} moved in beside ${to[0]} in ${splitYear}.` : `${q} walked away from ${from[0]} in ${splitYear}.`;
  else if (shows && from.length && to.length) line = `${q} drifted from ${from[0]} toward ${to[0]} between ${y0} and ${y1}.`;
  else if (shows) line = to.length ? `${q} drifted toward ${to[0]} between ${y0} and ${y1}.` : `${q} drifted away from ${from[0]} between ${y0} and ${y1}.`;
  else if (j.arrived) line = beside.length ? `${q} arrived in ${j.arrived}, beside ${and(beside.slice(0, 2))}.` : `${q} arrived in ${j.arrived}.`;
  else if (j.faded) line = `${q} faded from the web after ${j.faded}.`;
  else if (freq) line = `${q} is ${freq} than in ${y0} and still means what it did${beside.length ? `: ${and(beside)}` : ""}.`;
  else line = beside.length ? `${q} has kept the same company since ${y0}: ${and(beside)}.` : `${q} has not moved since ${y0}.`;
  if (flipped && j.arrived) line = line.replace(/\.$/, `, after arriving in ${j.arrived}.`);

  const max = Math.max(...j.allCounts, 1);
  return {
    word: j.word,
    verdict,
    from,
    to,
    beside,
    years: j.allYears,
    level: j.allCounts.map((c) => c / max),
    tone: j.allYears.map((y) =>
      y < y0 || y > y1 ? "absent" : splitYear === null ? "steady" : y < splitYear ? "before" : "after",
    ),
    splitYear,
    line,
  };
}

/** The same card from the committed feed alone: only the sharpest flips, but no network. */
export function summarizeFromFeed(raw: string): CardSummary | null {
  const word = raw.toLowerCase();
  const years = Array.from({ length: 12 }, (_, i) => 2014 + i);
  for (const y of feed.years) {
    const hit = y.words.find((x) => x.w === word);
    if (!hit) continue;
    const from = hit.from.slice(0, 3);
    const to = hit.to.slice(0, 3);
    return {
      word,
      verdict: `flipped in ${y.year}`,
      from,
      to,
      beside: [],
      years,
      level: years.map(() => 0.6),
      tone: years.map((yr) => (yr < y.year ? "before" : "after")),
      splitYear: y.year,
      line: `“${word}” left ${from[0]} for ${to[0]} in ${y.year}.`,
    };
  }
  return null;
}
