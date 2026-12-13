// Rules and storage for the daily game at /play. No backend: the calendar is a
// fixed list indexed by the UTC date, and a player's history lives in
// localStorage.
import { useSyncExternalStore } from "react";
import data from "@/lib/puzzles.json";

export type Puzzle = {
  w: string;
  /** "flip": the word changed company. "new": it did not exist before `year`. */
  kind: "flip" | "new";
  year: number;
  then: string[];
  now: string[];
  thenYears: number[];
  nowYears: number[];
  why: string;
};

export const PUZZLES = data.puzzles as Puzzle[];
/** Words the guess box accepts, most frequent first. */
export const GUESS = data.guess as string[];
const GUESS_SET = new Set(GUESS);

export const CLUES = 4;
export const DAY_MS = 86_400_000;
/** Day 1 of the calendar, UTC. */
export const EPOCH = Date.UTC(2026, 11, 1);
/** Practice never draws a word scheduled this soon, so it cannot spoil the calendar. */
const PRACTICE_GAP_DAYS = 30;
export const SHARE_URL = "https://worddrift.xyz/play";

export type Round = {
  /** Clues open, 1 to 4. */
  clue: number;
  /** What the player did at each clue so far: a wrong guess, or null for a pass. */
  tries: (string | null)[];
  status: "playing" | "won" | "lost";
};
export const NEW_ROUND: Round = { clue: 1, tries: [], status: "playing" };

export const dayNumber = (now: number) => Math.floor((now - EPOCH) / DAY_MS) + 1;
export const puzzleIndex = (day: number) => (((day - 1) % PUZZLES.length) + PUZZLES.length) % PUZZLES.length;
export const msToNextDay = (now: number) => DAY_MS - (((now - EPOCH) % DAY_MS) + DAY_MS) % DAY_MS;

/** Plural and singular count as the same guess. */
export function sameWord(a: string, b: string) {
  return a === b || a + "s" === b || b + "s" === a || a + "es" === b || b + "es" === a;
}
export const isKnown = (w: string) => GUESS_SET.has(w);

export function suggest(q: string, exclude: string[], shape?: { first: string; length: number }): string[] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const fit: string[] = [];
  const other: string[] = [];
  for (const w of GUESS) {
    if (!w.startsWith(s) || exclude.includes(w)) continue;
    if (shape && w[0] === shape.first && w.length === shape.length) fit.push(w);
    else other.push(w);
    if (fit.length >= 6 || (!shape && other.length >= 6)) break;
  }
  return [...fit, ...other].slice(0, 6);
}

export function guess(r: Round, p: Puzzle, word: string): Round {
  if (r.status !== "playing") return r;
  if (sameWord(word, p.w)) return { ...r, status: "won" };
  const tries = [...r.tries, word];
  return r.clue >= CLUES ? { ...r, tries, status: "lost" } : { clue: r.clue + 1, tries, status: "playing" };
}

/** Open the next clue without guessing; on the last clue this gives up. */
export function pass(r: Round): Round {
  if (r.status !== "playing") return r;
  const tries = [...r.tries, null];
  return r.clue >= CLUES ? { ...r, tries, status: "lost" } : { clue: r.clue + 1, tries, status: "playing" };
}

// ── the result line ─────────────────────────────────────────────────────────
// One glyph per clue: ◆ a wrong guess, ◇ a pass, ✦ the clue it was solved on,
// · never opened.
export function glyphs(r: Round): string {
  return Array.from({ length: CLUES }, (_, i) => {
    if (i < r.tries.length) return r.tries[i] === null ? "◇" : "◆";
    return r.status === "won" && i === r.tries.length ? "✦" : "·";
  }).join(" ");
}

export function shareText(r: Round, label: string, streak: number): string {
  const verdict = r.status === "won" ? `clue ${r.clue} of ${CLUES}` : "missed it";
  const lines = [`WordDrift ${label}: which word changed company?`, `${glyphs(r)}   ${verdict}`];
  if (streak > 1) lines.push(`streak ${streak}`);
  lines.push(SHARE_URL);
  return lines.join("\n");
}

// ── storage ─────────────────────────────────────────────────────────────────
export type Store = { v: 1; days: Record<string, Round>; practiced: number[] };
const KEY = "worddrift-play-v1";
const EMPTY: Store = { v: 1, days: {}, practiced: [] };

let cache: Store | null = null;
const listeners = new Set<() => void>();

function read(): Store {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (raw && raw.v === 1 && typeof raw.days === "object") cache = { ...EMPTY, ...raw };
  } catch {
    // private mode or a corrupt entry: play without history
  }
  return (cache ??= EMPTY);
}

export function updateStore(fn: (s: Store) => Store) {
  cache = fn(read());
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // storage full or blocked: the round still works in memory
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The player's history, or null until the page has hydrated. */
export const useStore = () => useSyncExternalStore(subscribe, read, () => null);

// The calendar day, or null until hydrated. `?day=N` overrides it for testing.
const noSubscribe = () => () => {};
function currentDay(): string {
  const o = new URLSearchParams(window.location.search).get("day");
  const n = o === null ? NaN : parseInt(o, 10);
  return Number.isFinite(n) ? `test:${n}` : `real:${dayNumber(Date.now())}`;
}
export function useDay(): { day: number; test: boolean } | null {
  const s = useSyncExternalStore(noSubscribe, currentDay, () => null);
  if (s === null) return null;
  const [kind, n] = s.split(":");
  return { day: parseInt(n, 10), test: kind === "test" };
}

export type Stats = { played: number; won: number; streak: number; best: number; dist: number[] };

/** Everything is derived from the per-day record, so it cannot drift out of step. */
export function stats(s: Store, today: number): Stats {
  const dist = Array.from({ length: CLUES + 1 }, () => 0);
  const done = Object.entries(s.days)
    .filter(([, r]) => r.status !== "playing")
    .map(([d, r]) => ({ d: parseInt(d, 10), r }))
    .sort((a, b) => a.d - b.d);
  let run = 0;
  let best = 0;
  let prev = NaN;
  let won = 0;
  for (const { d, r } of done) {
    if (r.status === "won") {
      run = d === prev + 1 ? run + 1 : 1;
      won++;
      dist[r.clue - 1]++;
    } else {
      run = 0;
      dist[CLUES]++;
    }
    best = Math.max(best, run);
    prev = d;
  }
  // A streak survives until a day has been missed outright.
  const streak = done.length && prev >= today - 1 ? run : 0;
  return { played: done.length, won, streak, best, dist };
}

export function pickPractice(s: Store, today: number): number {
  const soon = new Set(Array.from({ length: PRACTICE_GAP_DAYS + 1 }, (_, i) => puzzleIndex(today + i)));
  const all = PUZZLES.map((_, i) => i).filter((i) => !soon.has(i));
  const fresh = all.filter((i) => !s.practiced.includes(i));
  const from = fresh.length ? fresh : all;
  return from[Math.floor(Math.random() * from.length)];
}
