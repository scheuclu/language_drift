// Two words compared: everything the /pair/[a]/[b] page shows, computed in the
// browser from the two words' yearly vectors and neighbour lists.

import { loadWord } from "./data";
import { related } from "./journey";
import { cosine, loadVectors, yearVec, VECTOR_N_YEARS } from "./vectors";
import pairs from "./pairs.json";

const PRESENT_PM = 0.2; // below this a word was not in use; mirrors lib/journey.ts
const SPAN = 3; // years averaged at each end; mirrors scripts/precompute_pairs.py
const NEAR = 8;

export const INK_A = "#f4b860";
export const INK_B = "#3d9ee0";

export type PairSide = {
  word: string;
  pm: number[]; // per million, all 12 years
  first: number | null; // first year in use, if not 2014
  then: string[]; // nearest words in the first shared year
  now: string[]; // nearest words in the last shared year
};

export type Pair = {
  years: number[];
  a: PairSide;
  b: PairSide;
  sims: (number | null)[]; // cosine per year; null where either word was not in use
  shared: number[]; // indices of the years both were in use
  from: number; // mean of the first SPAN shared years (fewer if the overlap is short)
  to: number;
  span: number;
  noise: number; // usual year-to-year change of a pair this common (90th centile)
  sharedThen: string[]; // neighbours both words had in the first shared year
  sharedNow: string[];
};

export type PairResult =
  | { ok: true; pair: Pair }
  | { ok: false; missing: string[]; same?: boolean; apart?: boolean };

/** Usual year-to-year change in the similarity of two words, by the rarer word's frequency. */
export function pairNoise(pm: number): number {
  let v = pairs.noise[0].p90;
  for (const row of pairs.noise) if (pm >= row.pm) v = row.p90;
  return v;
}

const geoMean = (xs: number[]) => Math.exp(xs.reduce((s, x) => s + Math.log(Math.max(x, 1e-6)), 0) / Math.max(xs.length, 1));
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / Math.max(xs.length, 1);

export async function buildPair(rawA: string, rawB: string): Promise<PairResult> {
  const wa = rawA.toLowerCase();
  const wb = rawB.toLowerCase();
  if (wa === wb) return { ok: false, missing: [], same: true };
  const [da, db, va, vb] = await Promise.all([loadWord(wa), loadWord(wb), loadVectors(wa), loadVectors(wb)]);
  const missing = [...(da && va ? [] : [wa]), ...(db && vb ? [] : [wb])];
  if (!da || !db || !va || !vb) return { ok: false, missing };

  const years = da.y;
  const pmA = da.f.map((c) => c / 1000);
  const pmB = db.f.map((c) => c / 1000);
  const sims: (number | null)[] = [];
  const shared: number[] = [];
  for (let y = 0; y < VECTOR_N_YEARS; y++) {
    if (pmA[y] >= PRESENT_PM && pmB[y] >= PRESENT_PM) {
      sims.push(cosine(yearVec(va, y), yearVec(vb, y)));
      shared.push(y);
    } else sims.push(null);
  }
  if (shared.length < 2) return { ok: false, missing: [], apart: true };

  const span = Math.max(1, Math.min(SPAN, Math.floor(shared.length / 2)));
  const from = mean(shared.slice(0, span).map((y) => sims[y] as number));
  const to = mean(shared.slice(-span).map((y) => sims[y] as number));
  const y0 = shared[0];
  const y1 = shared[shared.length - 1];

  const near = (list: [string, number][] | undefined, self: string, other: string) => {
    const out: string[] = [];
    for (const [w] of list ?? []) {
      if (related(w, self) || w === other || out.some((o) => related(o, w))) continue;
      out.push(w);
      if (out.length >= NEAR) break;
    }
    return out;
  };
  const side = (word: string, d: typeof da, pm: number[], other: string): PairSide => {
    const first = pm.findIndex((p) => p >= PRESENT_PM);
    return {
      word,
      pm,
      first: first > 0 ? years[first] : null,
      then: near(d.n[y0], word, other),
      now: near(d.n[y1], word, other),
    };
  };
  const a = side(wa, da, pmA, wb);
  const b = side(wb, db, pmB, wa);
  const rarer = Math.min(geoMean(shared.map((y) => pmA[y])), geoMean(shared.map((y) => pmB[y])));

  return {
    ok: true,
    pair: {
      years,
      a,
      b,
      sims,
      shared,
      from,
      to,
      span,
      noise: pairNoise(rarer),
      sharedThen: a.then.filter((w) => b.then.includes(w)),
      sharedNow: a.now.filter((w) => b.now.includes(w)),
    },
  };
}

export const pairHref = (a: string, b: string) => `/pair/${encodeURIComponent(a)}/${encodeURIComponent(b)}`;
