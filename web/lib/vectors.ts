// 12 years × 300 dims, C-order float32 = 14400 bytes per word.
// All words are packed into one vecs.bin in space_index row order; we map
// word -> row and Range-fetch a single 14400-byte slice.
import { DATA_BASE } from "./data-source";

const DIM = 300;
const N_YEARS = 12;
const FILE_BYTES = N_YEARS * DIM * 4;

export type YearVecs = Float32Array; // length N_YEARS * DIM

const MAX_CACHED = 2000; // ~29 MB
const cache = new Map<string, YearVecs>();
const inflight = new Map<string, Promise<YearVecs | null>>();

let rowMap: Promise<Map<string, number>> | null = null;
function loadRowMap(): Promise<Map<string, number>> {
  if (!rowMap) {
    rowMap = fetch(`${DATA_BASE}/space_index.json`)
      .then((r) => r.json())
      .then(
        (idx: { words: string[] }) =>
          new Map(idx.words.map((w, i) => [w, i] as const)),
      );
    // Do not keep a failed load: on the server this module outlives a request.
    rowMap.catch(() => {
      rowMap = null;
    });
  }
  return rowMap;
}

/** Whether the word has vectors at all. Rejects if the index cannot be read. */
export async function inVocabulary(word: string): Promise<boolean> {
  return (await loadRowMap()).has(word.toLowerCase());
}

export async function loadVectors(word: string): Promise<YearVecs | null> {
  const key = word.toLowerCase();
  const cached = cache.get(key);
  if (cached) return cached;
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    try {
      const row = (await loadRowMap()).get(key);
      if (row === undefined) return null;
      const start = row * FILE_BYTES;
      // no-store: Chrome serialises concurrent Range requests to one cacheable
      // URL behind a cache lock (~40 slices took 9s); bypassing the HTTP cache
      // lets them run in parallel. Slices are memoised in `cache` above.
      const res = await fetch(`${DATA_BASE}/vecs.bin`, {
        cache: "no-store",
        headers: { Range: `bytes=${start}-${start + FILE_BYTES - 1}` },
      });
      if (!res.ok) return null;
      const buf = await res.arrayBuffer();
      if (buf.byteLength !== FILE_BYTES) {
        console.warn(`unexpected vector slice for "${key}": ${buf.byteLength}`);
        return null;
      }
      const arr = new Float32Array(buf);
      // Bounded, oldest first: the share-card route runs this on the server,
      // where the module lives far longer than one page view.
      if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value!);
      cache.set(key, arr);
      return arr;
    } catch {
      return null;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

export function yearVec(vecs: YearVecs, yi: number): Float32Array {
  return vecs.subarray(yi * DIM, (yi + 1) * DIM);
}

export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0,
    na = 0,
    nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

export const VECTOR_N_YEARS = N_YEARS;
export const VECTOR_DIM = DIM;
