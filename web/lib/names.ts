// "Is your name still a name?" Reads web/lib/names.json, written by
// scripts/precompute_names.py. Name-ness of a word in a year is how many of
// its 25 nearest neighbours that year are given names.
import data from "./names.json";

export type Code = "s" | "t" | "x" | "b" | "y" | "d" | "r" | "w" | "n";

export type NameEntry = {
  w: string;
  code: Code;
  /** Given names among the 25 nearest neighbours, per year; null = too rare that year. */
  counts: (number | null)[];
  /** Year of the break (taken, borrowed, given back), else 0. */
  year: number;
  then: string[];
  now: string[];
  /** Borrowed: the year whose neighbours are shown as the borrower. */
  dip: number;
};

export const YEARS: number[] = data.years;
export const K: number = data.k;
export const NAME_MIN: number = data.nameMin;
export const BAND: { lo: number[]; mid: number[]; hi: number[] } = data.band;
export const GALLERY: { id: string; title: string; note: string; words: string[] }[] = data.gallery;
export const HELD: string[] = data.held;
export const VALIDATION = data.validation;
export const COUNTS = data.counts as Partial<Record<Code, number>>;

const RAW = data.names as unknown as Record<string, (string | number)[]>;
export const N_NAMES = Object.keys(RAW).length;

/** What a person types, reduced to a vocabulary key. */
export function clean(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z]/g, "")
    .slice(0, 24);
}

export function lookup(raw: string): NameEntry | null {
  const w = clean(raw);
  const e = Object.prototype.hasOwnProperty.call(RAW, w) ? RAW[w] : null;
  if (!e) return null;
  const words = (v: unknown) => (typeof v === "string" && v ? v.split(" ") : []);
  return {
    w,
    code: e[0] as Code,
    counts: [...(e[1] as string)].map((c) => (c === "-" ? null : parseInt(c, 36))),
    year: (e[2] as number) || 0,
    then: words(e[3]),
    now: words(e[4]),
    dip: (e[5] as number) || 0,
  };
}

const list = (ws: string[], n = 3) => {
  const a = ws.slice(0, n);
  return a.length <= 1 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}`;
};

const mean = (a: (number | null)[]) => {
  const v = a.filter((x): x is number => x !== null);
  return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : 0;
};

export type Verdict = {
  /** The verdict in large type; `year` is set apart so it can be coloured. */
  head: string;
  year?: string;
  tail?: string;
  line: string;
  /** Pre-written line for the share button. */
  share: string;
  /** Page title, without the site name. */
  title: string;
  tone: "held" | "left" | "joined" | "plain";
};

/** The verdict for a word that has an entry. All wording is about the word's company on the web. */
export function verdict(e: NameEntry): Verdict {
  const q = `“${e.w}”`;
  const first = e.counts[0] ?? 0;
  const last = e.counts[e.counts.length - 1] ?? 0;
  const early = mean(e.counts.slice(0, 3));
  const ask = "What about yours?";
  const lastYear = YEARS[YEARS.length - 1];
  switch (e.code) {
    case "t": {
      const fresh = e.year === lastYear;
      return {
        head: "Taken in",
        year: String(e.year),
        line: `Until ${e.year - 1}, ${q} sat among given names on the web. Since ${e.year} it sits beside ${list(e.now)}.${fresh ? " That is one year so far." : ""}`,
        share: `${q} stopped being a name in ${e.year}. ${ask}`,
        title: `${q} stopped being a name in ${e.year}`,
        tone: "left",
      };
    }
    case "x":
      return {
        head: "Taken in",
        year: String(e.year),
        tail: "by spam",
        line: `Casino, pill and shop pages took the word over: it now sits beside ${list(e.now)}. That is the web filling with spam, not a story about the name.`,
        share: `${q} was taken over by spam pages in ${e.year}. ${ask}`,
        title: `${q} was taken over by spam pages in ${e.year}`,
        tone: "left",
      };
    case "b":
      return {
        head: "Borrowed in",
        year: String(e.year),
        line: `For a while ${q} sat beside ${list(e.now)}. By ${lastYear} it was back among given names.`,
        share: `${q} was borrowed in ${e.year} and given back. ${ask}`,
        title: `${q} was borrowed in ${e.year}, then given back`,
        tone: "left",
      };
    case "y":
      return {
        head: "Borrowed in",
        year: String(e.year),
        tail: "by spam",
        line: `For a while spam pages held the word (${list(e.now)}). By ${lastYear} it was back among given names.`,
        share: `${q} was borrowed by spam pages in ${e.year} and given back. ${ask}`,
        title: `${q} was borrowed by spam pages in ${e.year}`,
        tone: "left",
      };
    case "d":
      return {
        head: "Fading.",
        line: `There is no single year to point at, but the given names around ${q} thinned from ${early} of ${K} to ${last}. It now also sits beside ${list(e.now)}.`,
        share: `${q} is fading as a name on the web. ${ask}`,
        title: `${q} is fading as a name`,
        tone: "left",
      };
    case "n":
      return {
        head: "Given back in",
        year: String(e.year),
        line: `In ${YEARS[0]}, ${q} sat beside ${list(e.then)}. Since ${e.year} it is among given names.`,
        share: `${q} went back to being a name in ${e.year}. ${ask}`,
        title: `${q} went back to being a name in ${e.year}`,
        tone: "joined",
      };
    case "w":
      return {
        head: "Never just a name.",
        line: `On the web, ${q} has other company. Only ${early} of its ${K} nearest neighbours were given names in ${YEARS[0]}–${YEARS[2]}${e.now.length ? `; it sits beside ${list(e.now)}` : ""}.`,
        share: `On the web, ${q} has never been just a name. ${ask}`,
        title: `${q} has never been just a name`,
        tone: "plain",
      };
    case "r":
      return {
        head: "Too rare to follow.",
        line: `${q} sat among given names in ${YEARS[0]}–${YEARS[2]}, but in some later years it turns up less than once in five million words, too seldom to place.`,
        share: `${q} is too rare on the web to follow. ${ask}`,
        title: `${q} is too rare to follow`,
        tone: "plain",
      };
    default:
      return {
        head: "Still a name.",
        line: `In ${lastYear}, ${last} of the ${K} words closest to ${q} are given names. In ${YEARS[0]} it was ${first}.`,
        share: `${q} is still a name on the web. ${ask}`,
        title: `${q} is still a name`,
        tone: "held",
      };
  }
}

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Names in the data that look like what was typed, nearest first. */
export function similar(raw: string, n = 5): string[] {
  const w = clean(raw);
  if (!w) return [];
  return Object.keys(RAW)
    .filter((k) => k !== w && RAW[k][0] !== "w" && RAW[k][0] !== "r")
    .map((k) => [k, editDistance(w, k) - (k[0] === w[0] ? 0.5 : 0)] as const)
    .filter(([k, d]) => d <= Math.max(2, Math.min(w.length, k.length) / 2))
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([k]) => k);
}

/** The entry in the shape the social card (lib/og.tsx wordCard) draws. */
export function cardSummary(e: NameEntry) {
  const v = verdict(e);
  const moved = "txbydn".includes(e.code);
  return {
    word: e.w,
    verdict: v.title.replace(`“${e.w}” `, ""),
    from: moved ? e.then.slice(0, 3) : [],
    to: moved ? e.now.slice(0, 3) : [],
    beside: e.code === "w" ? e.now.slice(0, 3) : ["given names"],
    years: YEARS,
    level: e.counts.map((c) => (c ?? 0) / K),
    tone: e.counts.map((c) => (c === null ? "absent" : c >= NAME_MIN ? "steady" : "after")) as (
      | "after"
      | "steady"
      | "past"
      | "absent"
    )[],
    splitYear: e.year || null,
    line: v.share,
  };
}
