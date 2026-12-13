// Year pages ("yearbook"). The data is computed by scripts/precompute_years.py.
import data from "./years.json";

export type Kind = "none" | "spam" | "crawl" | "prose";
export type Source = { kind: Exclude<Kind, "none">; label: string; seeds: string[] };
/** A headline item: a source (g, its words added up) or one unlabelled word (w). */
export type HeadItem = { g?: number; w?: string; pm: number };
export type Tagged = { w: string; g: number };
export type YearPage = {
  year: number;
  head: HeadItem[];
  out: HeadItem[];
  series: { w: string; pm: number[] }[];
  kinds: Partial<Record<Kind, number>>;
  sources: { g: number; n: number; pm: number[] }[];
  moment: (Tagged & { pm: number; x: number })[];
  rose: (Tagged & { a: number; b: number })[];
  fell: (Tagged & { a: number; b: number })[];
  gone: (Tagged & { pm: number; py: number })[];
  arrived: (Tagged & { to: string[]; pm: number })[];
  moved: number | null;
};

export const YEARS: number[] = data.years;
export const SOURCES = data.sources as Source[];
export const PAGES = data.pages as YearPage[];
export const LIMITS = data.limits;

export const KINDS: { id: Kind; name: string; ink: string; note: string }[] = [
  { id: "none", name: "no known source", ink: "#f4b860", note: "Not close to any source we have named. Events, products and people are in here, and so is whatever we have not named yet." },
  { id: "spam", name: "spam", ink: "#e25a8c", note: "Pages made to sell or to rank: casinos, pills, dating, essay mills, catalogues." },
  { id: "crawl", name: "the crawl", ink: "#3d9ee0", note: "A kind of page entering or leaving the sample: patents, sports wires, citation lists, forums." },
  { id: "prose", name: "machine prose", ink: "#8b6cff", note: "The register of software-written text." },
];
export const KIND_INK = Object.fromEntries(KINDS.map((k) => [k.id, k.ink])) as Record<Kind, string>;

export const kindOf = (g: number): Kind => (g < 0 ? "none" : SOURCES[g].kind);
export const labelOf = (g: number): string => (g < 0 ? "" : SOURCES[g].label);
export const fmt = (v: number) =>
  v >= 100 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(0) : v.toFixed(1);
export const pageOf = (year: number) => PAGES.find((p) => p.year === year);
