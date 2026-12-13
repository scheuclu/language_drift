// A word's journey: everything the /w/[word] page shows, computed in the
// browser from one word's 12 yearly vectors plus the vectors of the words it
// kept company with.
//
// The core idea is the same one scripts/precompute_feed.py uses to find flips:
// a real change of meaning leaves two stable regimes (years that agree with
// each other before, years that agree after, little agreement across), while
// sampling noise never does.

import { loadWord } from "./data";
import { loadVectors, yearVec, VECTOR_DIM, VECTOR_N_YEARS } from "./vectors";
import feed from "./feed.json";

export type Role = "left" | "joined" | "stayed";

export type Landmark = {
  w: string;
  sims: number[]; // cosine to the hero, per year
  pre: number;
  post: number;
  delta: number; // post - pre
  role: Role;
  x: number; // 2D layout, roughly [-1, 1]
  y: number;
};

export type JourneyKind = "flip" | "drift" | "steady";

export type Journey = {
  word: string;
  years: number[];
  counts: number[]; // raw yearly counts (corpus is ~1B tokens/year)
  pm: number[]; // per-million frequency
  selfSim: number[][];
  split: number; // index of the first year of the "after" regime
  score: number; // min(within) - cross at the split
  kind: JourneyKind;
  faint: boolean; // too rare for the picture to be more than a sketch
  rare: boolean[]; // per year: too rare to place reliably
  landmarks: Landmark[];
  path: { x: number; y: number }[]; // hero position per year
  // Everything above covers only the years the word was in use. If that is
  // not the whole period, these say when it arrived and when it faded.
  arrived: number | null;
  faded: number | null;
  allYears: number[]; // the whole period, including years outside the window
  allCounts: number[];
};

const D = VECTOR_DIM;
const NY = VECTOR_N_YEARS;
const RARE_PM = 2; // below this a single year's vector is mostly noise
const PRESENT_PM = 0.2; // below this the word was not in use; mirrors analysis/web_vocab.py
const FLIP_SCORE = 0.07;
const DRIFT_SCORE = 0.05;
const ROLE_DELTA = 0.06;

function unit(v: Float32Array): Float32Array {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  const inv = s > 0 ? 1 / Math.sqrt(s) : 0;
  const o = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) o[i] = v[i] * inv;
  return o;
}

function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function meanOf(vs: Float32Array[]): Float32Array {
  const o = new Float32Array(D);
  for (const v of vs) for (let i = 0; i < D; i++) o[i] += v[i];
  return unit(o);
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(xs.length, 1);

// delve/delves, zoom/zooming: true, but they say nothing about meaning.
export function related(a: string, b: string): boolean {
  if (a === b) return true;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return s.length >= 4 && l.startsWith(s.slice(0, Math.max(4, s.length - 1)));
}

function blockMean(S: number[][], r0: number, r1: number, c0: number, c1: number, skipDiag: boolean) {
  let s = 0;
  let n = 0;
  for (let i = r0; i < r1; i++)
    for (let j = c0; j < c1; j++) {
      if (skipDiag && i === j) continue;
      s += S[i][j];
      n++;
    }
  return n ? s / n : 0;
}

export function findSplit(S: number[][]): { k: number; score: number } {
  const n = S.length;
  let best = { k: Math.min(2, n), score: -1 };
  for (let k = 2; k <= n - 2; k++) {
    const within = Math.min(blockMean(S, 0, k, 0, k, true), blockMean(S, k, n, k, n, true));
    const score = within - blockMean(S, 0, k, k, n, false);
    if (score > best.score) best = { k, score };
  }
  return best;
}

/** Expected year-to-year cosine distance from sampling noise alone. */
export function noiseFloor(pm: number): number {
  const table = feed.noise;
  let m = table[0].median;
  for (const row of table) if (pm >= row.pm) m = row.median;
  return m;
}

export async function buildJourney(raw: string): Promise<Journey | null> {
  const word = raw.toLowerCase();
  const [data, vecs] = await Promise.all([loadWord(word), loadVectors(word)]);
  if (!data || !vecs) return null;

  // The word's live window: from the first to the last year it was in use.
  // Outside it the stored vector is only the shared starting point, so those
  // years are left out of every comparison.
  const pmAll = data.f.map((c) => c / 1000);
  let first = pmAll.findIndex((p) => p >= PRESENT_PM);
  let last = pmAll.length - 1 - [...pmAll].reverse().findIndex((p) => p >= PRESENT_PM);
  if (first < 0 || last - first < 2) [first, last] = [0, NY - 1];
  const win = range(first, last + 1);
  const n = win.length;

  const hero = win.map((y) => unit(yearVec(vecs, y)));
  const selfSim = hero.map((a) => hero.map((b) => dot(a, b)));
  const pm = win.map((y) => pmAll[y]);
  const rare = pm.map((p) => p < RARE_PM);

  // --- what kind of journey is this? ---
  const { k, score } = findSplit(selfSim);
  const b = Math.min(4, Math.floor(n / 2)); // size of the early and late blocks
  let kind: JourneyKind = "steady";
  let split = k;
  if (n >= 4 && score >= FLIP_SCORE) kind = "flip";
  else {
    const within = b >= 2 ? Math.min(blockMean(selfSim, 0, b, 0, b, true), blockMean(selfSim, n - b, n, n - b, n, true)) : 0;
    if (b >= 2 && within - blockMean(selfSim, 0, b, n - b, n, false) >= DRIFT_SCORE) kind = "drift";
    split = Math.floor(n / 2);
  }
  const preYears = kind === "flip" ? range(0, split) : range(0, Math.max(b, 1));
  const postYears = kind === "flip" ? range(split, n) : range(n - Math.max(b, 1), n);

  // --- landmarks: the words it kept company with, held fixed ---
  const best = new Map<string, number>();
  for (const list of win.map((y) => data.n[y] ?? []))
    for (const [w, s] of list.slice(0, 10)) {
      if (related(w, word)) continue;
      best.set(w, Math.max(best.get(w) ?? -1, s));
    }
  const names: string[] = [];
  for (const [w] of [...best.entries()].sort((a, b) => b[1] - a[1])) {
    if (names.some((o) => related(o, w))) continue;
    names.push(w);
    if (names.length >= 44) break;
  }
  const loaded = await Promise.all(names.map((w) => loadVectors(w)));
  const cands: { w: string; v: Float32Array }[] = [];
  loaded.forEach((lv, i) => {
    if (!lv) return;
    cands.push({ w: names[i], v: meanOf(Array.from({ length: NY }, (_, y) => unit(yearVec(lv, y)))) });
  });

  const scored = cands.map((c) => {
    const sims = hero.map((h) => dot(h, c.v));
    const pre = avg(preYears.map((y) => sims[y]));
    const post = avg(postYears.map((y) => sims[y]));
    return { ...c, sims, pre, post, delta: post - pre };
  });
  const moved = kind !== "steady";
  const left = moved
    ? scored.filter((c) => c.delta < -ROLE_DELTA).sort((a, b) => a.delta - b.delta).slice(0, 6)
    : [];
  const joined = moved
    ? scored.filter((c) => c.delta > ROLE_DELTA).sort((a, b) => b.delta - a.delta).slice(0, 6)
    : [];
  const taken = new Set([...left, ...joined].map((c) => c.w));
  const stayed = scored
    .filter((c) => !taken.has(c.w))
    .sort((a, b) => avg(b.sims) - avg(a.sims))
    .slice(0, moved ? 4 : 10);
  const chosen = [
    ...left.map((c) => ({ ...c, role: "left" as Role })),
    ...joined.map((c) => ({ ...c, role: "joined" as Role })),
    ...stayed.map((c) => ({ ...c, role: "stayed" as Role })),
  ];

  // --- 2D layout. x runs old -> new; y is the main remaining spread. ---
  const preC = meanOf(preYears.map((y) => hero[y]));
  const postC = meanOf(postYears.map((y) => hero[y]));
  const pts = [...chosen.map((c) => c.v), ...hero];
  const centre = new Float32Array(D);
  for (const p of pts) for (let i = 0; i < D; i++) centre[i] += p[i] / pts.length;
  const centred = pts.map((p) => {
    const o = new Float32Array(D);
    for (let i = 0; i < D; i++) o[i] = p[i] - centre[i];
    return o;
  });
  let u: Float32Array;
  if (moved) {
    const d = new Float32Array(D);
    for (let i = 0; i < D; i++) d[i] = postC[i] - preC[i];
    u = unit(d);
  } else u = principal(centred, null);
  const v = principal(centred, u);
  const xs = centred.map((p) => dot(p, u));
  const ys = centred.map((p) => dot(p, v));
  const sx = Math.max(...xs.map(Math.abs), 1e-6);
  const sy = Math.max(...ys.map(Math.abs), 1e-6);
  const nL = chosen.length;

  return {
    word,
    years: win.map((y) => data.y[y]),
    counts: win.map((y) => data.f[y]),
    pm,
    selfSim,
    split,
    score,
    kind,
    faint: avg(pm) < 4,
    rare,
    landmarks: chosen.map((c, i) => ({
      w: c.w,
      sims: c.sims,
      pre: c.pre,
      post: c.post,
      delta: c.delta,
      role: c.role,
      x: xs[i] / sx,
      y: ys[i] / sy,
    })),
    path: hero.map((_, y) => ({ x: xs[nL + y] / sx, y: ys[nL + y] / sy })),
    arrived: first > 0 ? data.y[first] : null,
    faded: last < NY - 1 ? data.y[last] : null,
    allYears: data.y,
    allCounts: data.f,
  };
}

function range(a: number, b: number): number[] {
  return Array.from({ length: b - a }, (_, i) => a + i);
}

// Top principal direction by power iteration, optionally orthogonal to `ortho`.
function principal(rows: Float32Array[], ortho: Float32Array | null): Float32Array {
  let v: Float32Array = new Float32Array(D);
  for (let i = 0; i < D; i++) v[i] = Math.sin(i * 12.9898 + 1) * 0.5; // deterministic start
  const clean = (x: Float32Array) => {
    if (ortho) {
      const p = dot(x, ortho);
      for (let i = 0; i < D; i++) x[i] -= p * ortho[i];
    }
    return unit(x);
  };
  v = clean(v);
  for (let it = 0; it < 40; it++) {
    const next = new Float32Array(D);
    for (const r of rows) {
      const p = dot(r, v);
      for (let i = 0; i < D; i++) next[i] += p * r[i];
    }
    v = clean(next);
  }
  return v;
}

// Chart colours, validated for colour-blind separation on the site's surface.
export const ROLE_INK: Record<Role, string> = {
  left: "#e25a8c",
  joined: "#3d9ee0",
  stayed: "#7d7f8a",
};
export const HERO_INK = "#f4b860";
