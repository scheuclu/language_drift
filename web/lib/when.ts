// The /when page: which words in a pasted text carry a date.
// Everything here runs in the browser. The fit mirrors scripts/precompute_when.py
// (same tokenizer as pipeline/tokenizer.py, same score, same exclusions); keep
// the two in step.
import { DATA_BASE } from "./data-source";
import when from "./when.json";

export const YEARS: number[] = when.years;
const NY = YEARS.length;
const ALPHA = when.alpha;

/** Three periods, in the site's three inks. */
export const ERAS = [
  { label: "2014–16", from: 0, to: 2, ink: "#3d9ee0" },
  { label: "2017–22", from: 3, to: 8, ink: "#e25a8c" },
  { label: "2023–25", from: 9, to: 11, ink: "#f4b860" },
] as const;
export const eraOf = (yi: number) => (yi <= 2 ? 0 : yi <= 8 ? 1 : 2);

// A word is listed when its best three-year window is at least twice its
// worst, and the best reaches one use per million.
const MIN_RATIO = 2;
const MIN_PEAK_PM = 1;

const NAME = 1;
const FAMILY = 2;
const REGISTER = 4;

export type Model = {
  index: Map<string, number>;
  n: number;
  /** Year-major: freq[yi * n + word] = uses per million that year. */
  freq: Float32Array;
  flags: Uint8Array;
  family: Map<number, string>;
  arrival: Map<number, number>;
};

let cache: Promise<Model> | null = null;

export function loadModel(): Promise<Model> {
  if (cache) return cache;
  cache = (async () => {
    const [idxRes, binRes] = await Promise.all([
      fetch(`${DATA_BASE}/space_index.json`),
      fetch(`${DATA_BASE}/space_freq.bin`),
    ]);
    if (!idxRes.ok || !binRes.ok) throw new Error("word counts unavailable");
    const words = ((await idxRes.json()) as { words: string[] }).words;
    const n = words.length;
    const freq = new Float32Array(await binRes.arrayBuffer());
    if (freq.length !== NY * n) throw new Error("word counts do not match the word list");
    const index = new Map<string, number>();
    words.forEach((w, i) => index.set(w, i));
    const flags = new Uint8Array(n);
    const mark = (w: string, bit: number) => {
      const i = index.get(w);
      if (i !== undefined) flags[i] |= bit;
      return i;
    };
    when.names.forEach((w) => mark(w, NAME));
    when.machine.forEach((w) => mark(w, REGISTER));
    const family = new Map<number, string>();
    for (const f of when.families)
      for (const w of f.words) {
        const i = mark(w, FAMILY);
        if (i !== undefined) family.set(i, f.label);
      }
    const arrival = new Map<number, number>();
    for (const [w, y] of Object.entries(when.arrival as Record<string, number>)) {
      const i = index.get(w);
      if (i !== undefined) arrival.set(i, y);
    }
    return { index, n, freq, flags, family, arrival };
  })();
  cache.catch(() => (cache = null));
  return cache;
}

export type Token = { start: number; end: number; w: string };

/** pipeline/tokenizer.py, with positions in the original text. */
export function tokenize(text: string): Token[] {
  const blank = (m: string) => " ".repeat(m.length);
  const clean = text.replace(/https?:\/\/\S+/gi, blank).replace(/&[a-zA-Z]+;|&#\d+;/g, blank);
  const out: Token[] = [];
  for (const m of clean.matchAll(/[A-Za-z0-9'\-]+/g)) {
    let a = 0;
    let b = m[0].length;
    while (a < b && (m[0][a] === "'" || m[0][a] === "-")) a++;
    while (b > a && (m[0][b - 1] === "'" || m[0][b - 1] === "-")) b--;
    const w = m[0].slice(a, b).toLowerCase();
    if (w.length >= 2 && !/^\d+$/.test(w)) out.push({ start: m.index + a, end: m.index + b, w });
  }
  return out;
}

export type Tag = { kind: "register" | "arrival" | "family" | "name"; label: string };

export type Evidence = {
  w: string;
  count: number;
  pm: number[];
  /** Period in which the word was most used. */
  era: number;
  /** Best three-year window over the worst. */
  ratio: number;
  best: string;
  worst: string;
  tag: Tag | null;
  /** False for names and topic families: shown, but not used in the fit. */
  counted: boolean;
};

export type Analysis = {
  tokens: number;
  known: number;
  /** One entry per year, summing to 1; null when the text is too short. */
  post: number[] | null;
  eraMass: number[] | null;
  evidence: Evidence[];
  /** The newest word in the text and the first year the crawl has it. */
  floor: { year: number; words: string[] } | null;
  register: { hits: number; words: string[]; rate: number };
  /** Where each listed word sits in the text. */
  spans: { start: number; end: number; ev: number }[];
};

const WINDOWS = ["2014–16", "2017–19", "2020–22", "2023–25"];

export function analyse(text: string, m: Model): Analysis {
  const toks = tokenize(text);
  const counts = new Map<number, number>();
  const wordOf = new Map<number, string>();
  let known = 0;
  let hits = 0;
  for (const t of toks) {
    const i = m.index.get(t.w);
    if (i === undefined) continue;
    known++;
    if (m.flags[i] & REGISTER) hits++;
    counts.set(i, (counts.get(i) ?? 0) + 1);
    wordOf.set(i, t.w);
  }

  const score = new Array<number>(NY).fill(0);
  const evidence: Evidence[] = [];
  const evOf = new Map<number, number>();
  const regWords: string[] = [];
  let floorYear = 0;
  let floorWords: string[] = [];
  const l = new Array<number>(NY);

  // Most common first, so ties in the lists read naturally.
  for (const [i, count] of [...counts].sort((a, b) => a[0] - b[0])) {
    const pm: number[] = [];
    let mean = 0;
    for (let y = 0; y < NY; y++) {
      pm.push(m.freq[y * m.n + i]);
      l[y] = Math.log(pm[y] + ALPHA);
      mean += l[y] / NY;
    }
    const flag = m.flags[i];
    const counted = !(flag & (NAME | FAMILY));
    if (counted) for (let y = 0; y < NY; y++) score[y] += l[y] - mean;

    const word = wordOf.get(i)!;
    if (flag & REGISTER) regWords.push(word);
    const first = m.arrival.get(i);
    if (first !== undefined && counted) {
      if (first > floorYear) [floorYear, floorWords] = [first, [word]];
      else if (first === floorYear) floorWords.push(word);
    }

    const win = [0, 1, 2, 3].map((k) => (pm[3 * k] + pm[3 * k + 1] + pm[3 * k + 2]) / 3);
    const hi = win.indexOf(Math.max(...win));
    const lo = win.indexOf(Math.min(...win));
    const ratio = (win[hi] + ALPHA) / (win[lo] + ALPHA);
    if (ratio < MIN_RATIO || win[hi] < MIN_PEAK_PM) continue;
    const tag: Tag | null =
      flag & FAMILY
        ? { kind: "family", label: m.family.get(i)!.toLowerCase() }
        : flag & NAME
          ? { kind: "name", label: "name" }
          : first !== undefined
            ? { kind: "arrival", label: `new in ${first}` }
            : flag & REGISTER
              ? { kind: "register", label: "post-2022 register" }
              : null;
    evOf.set(i, evidence.length);
    evidence.push({
      w: word,
      count,
      pm,
      era: hi === 0 ? 0 : hi === 3 ? 2 : 1,
      ratio,
      best: WINDOWS[hi],
      worst: WINDOWS[lo],
      tag,
      counted,
    });
  }

  // Strongest first; the spans keep pointing at the right rows.
  const order = evidence.map((_, k) => k).sort((a, b) => evidence[b].ratio - evidence[a].ratio);
  const rank = new Map(order.map((k, r) => [k, r]));
  const sorted = order.map((k) => evidence[k]);
  const spans: Analysis["spans"] = [];
  for (const t of toks) {
    const i = m.index.get(t.w);
    const k = i === undefined ? undefined : evOf.get(i);
    if (k !== undefined) spans.push({ start: t.start, end: t.end, ev: rank.get(k)! });
  }

  let post: number[] | null = null;
  let eraMass: number[] | null = null;
  if (known >= when.minWords) {
    const top = Math.max(...score);
    const e = score.map((s) => Math.exp((s - top) / when.T));
    const z = e.reduce((a, b) => a + b, 0);
    post = e.map((v) => v / z);
    eraMass = [0, 0, 0];
    post.forEach((p, y) => (eraMass![eraOf(y)] += p));
  }

  return {
    tokens: toks.length,
    known,
    post,
    eraMass,
    evidence: sorted,
    floor: floorYear ? { year: floorYear, words: floorWords } : null,
    register: { hits, words: regWords, rate: known ? (hits / known) * 1000 : 0 },
    spans,
  };
}
