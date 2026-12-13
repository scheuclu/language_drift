// Social cards (1200×630), drawn with next/og. Server only: reads the font
// files from disk. Satori lays out with flexbox alone, hence the inline styles.

import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CardSummary, Tone } from "./card";

export const OG_SIZE = { width: 1200, height: 630 };

const BG = "#07080c";
const FG = "#e8e6e0";
const GOLD = "#f4b860";
const PINK = "#e25a8c";
const BLUE = "#3d9ee0";
const GREY = "#7d7f8a";
const DIM = "rgba(232,230,224,0.14)";
const TONE: Record<Tone, string> = { before: PINK, after: BLUE, steady: GOLD, past: "rgba(232,230,224,0.3)", absent: DIM };

// These never change until a retrain, and a deploy clears the CDN.
const CACHE_LONG = "public, max-age=86400, s-maxage=31536000, stale-while-revalidate=604800";
// A card drawn without its data (unknown word, or the data store did not answer).
const CACHE_SHORT = "public, max-age=600, s-maxage=3600";

let fonts: Promise<{ name: string; data: ArrayBuffer; weight: 400; style: "normal" | "italic" }[]> | null = null;
function loadFonts() {
  if (!fonts) {
    const dir = join(process.cwd(), "assets/fonts");
    const read = async (file: string) => {
      const b = await readFile(join(dir, file));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    };
    fonts = Promise.all([read("InstrumentSerif-Regular.ttf"), read("InstrumentSerif-Italic.ttf")]).then(([r, i]) => [
      { name: "Instrument Serif", data: r, weight: 400 as const, style: "normal" as const },
      { name: "Instrument Serif", data: i, weight: 400 as const, style: "italic" as const },
    ]);
    fonts.catch(() => {
      fonts = null;
    });
  }
  return fonts;
}

async function respond(el: React.ReactElement, long: boolean) {
  return new ImageResponse(el, {
    ...OG_SIZE,
    fonts: await loadFonts(),
    headers: { "Cache-Control": long ? CACHE_LONG : CACHE_SHORT },
  });
}

const SERIF = "Instrument Serif";

function Frame({ children, tag }: { children: React.ReactNode; tag: string }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: BG,
        backgroundImage:
          "radial-gradient(900px 520px at 12% 0%, rgba(244,184,96,0.13), rgba(7,8,12,0) 70%), radial-gradient(800px 500px at 100% 100%, rgba(139,108,255,0.12), rgba(7,8,12,0) 70%)",
        color: FG,
        padding: "44px 64px 46px",
        fontFamily: SERIF,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 38 }}>
          <div style={{ width: 14, height: 14, borderRadius: 14, background: GOLD, marginRight: 14 }} />
          WordDrift
        </div>
        <div style={{ display: "flex", fontFamily: "Geist", fontSize: 20, letterSpacing: 4, color: "rgba(232,230,224,0.55)" }}>{tag}</div>
      </div>
      {children}
    </div>
  );
}

function Dot({ c }: { c: string }) {
  return <div style={{ width: 20, height: 20, borderRadius: 20, background: c, marginRight: 16, flexShrink: 0 }} />;
}

// Keep a list of neighbours on one line: drop words from the end until it fits.
function fit(ws: string[], budget: number): string {
  const out = [...ws];
  while (out.length > 1 && out.join(", ").length > budget) out.pop();
  return out.join(", ");
}

function Bars({ level, tone, years, splitYear, height }: { level: number[]; tone: Tone[]; years: number[]; splitYear: number | null; height: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", alignItems: "flex-end", height }}>
        {level.map((l, i) => (
          <div
            key={i}
            style={{
              flex: 1,
              marginRight: i < level.length - 1 ? 8 : 0,
              height: tone[i] === "absent" ? 6 : Math.max(8, Math.round(l * height)),
              background: TONE[tone[i]],
              opacity: tone[i] === "steady" ? 0.85 : 1,
              borderRadius: 4,
            }}
          />
        ))}
      </div>
      <div style={{ display: "flex", marginTop: 10, fontFamily: "Geist", fontSize: 19, letterSpacing: 1 }}>
        {years.map((y, i) => {
          const edge = i === 0 || i === years.length - 1;
          const hit = y === splitYear;
          return (
            <div
              key={y}
              style={{
                flex: 1,
                marginRight: i < years.length - 1 ? 8 : 0,
                display: "flex",
                justifyContent: "center",
                color: hit ? GOLD : "rgba(232,230,224,0.5)",
              }}
            >
              {hit || (edge && (splitYear === null || Math.abs(y - splitYear) > 1)) ? String(y) : ""}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function wordSize(word: string, max: number, width: number): number {
  // Instrument Serif lower case runs about 0.42em a letter.
  return Math.round(Math.min(max, width / (Math.max(word.length, 1) * 0.45)));
}

export function wordCard(s: CardSummary) {
  const size = wordSize(s.word, 204, 1072);
  const moved = s.from.length > 0 || s.to.length > 0;
  const both = s.from.length > 0 && s.to.length > 0;
  const budget = both ? 24 : 44;
  return respond(
    <Frame tag="ENGLISH ON THE WEB · 2014–2025">
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center", paddingBottom: 18 }}>
        <div style={{ display: "flex", fontSize: size, lineHeight: 1, letterSpacing: -size * 0.02, marginTop: -8 }}>{s.word}</div>
        <div style={{ display: "flex", fontSize: 62, lineHeight: 1.1, fontStyle: "italic", color: GOLD, marginTop: 10 }}>{s.verdict}</div>
        <div style={{ display: "flex", alignItems: "center", fontSize: 44, lineHeight: 1.1, marginTop: 22 }}>
          {moved ? (
            <>
              {s.from.length > 0 && (
                <div style={{ display: "flex", alignItems: "center" }}>
                  <Dot c={PINK} />
                  {fit(s.from, budget)}
                </div>
              )}
              <div style={{ display: "flex", color: "rgba(232,230,224,0.5)", margin: "0 22px" }}>{s.from.length ? "→" : "toward"}</div>
              {s.to.length > 0 ? (
                <div style={{ display: "flex", alignItems: "center" }}>
                  <Dot c={BLUE} />
                  {fit(s.to, budget)}
                </div>
              ) : (
                <div style={{ display: "flex", color: "rgba(232,230,224,0.5)" }}>elsewhere</div>
              )}
            </>
          ) : (
            <div style={{ display: "flex", alignItems: "center" }}>
              <Dot c={GREY} />
              <div style={{ display: "flex", color: "rgba(232,230,224,0.55)", marginRight: 14 }}>beside</div>
              {fit(s.beside, budget)}
            </div>
          )}
        </div>
      </div>
      <Bars level={s.level} tone={s.tone} years={s.years} splitYear={s.splitYear} height={76} />
    </Frame>,
    true,
  );
}

/**
 * No journey for this word: the site's card. `unknown` says the word is known
 * not to be in the vocabulary, as opposed to the data not having loaded.
 */
export function genericCard(word: string | null, unknown = false) {
  const years = Array.from({ length: 12 }, (_, i) => 2014 + i);
  return respond(
    <Frame tag="ENGLISH ON THE WEB · 2014–2025">
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        {word && (
          <div style={{ display: "flex", fontSize: wordSize(word, 120, 1072), lineHeight: 1, color: unknown ? "rgba(232,230,224,0.4)" : FG, marginBottom: 18 }}>{word}</div>
        )}
        <div style={{ display: "flex", fontSize: word ? 92 : 128, lineHeight: 1 }}>Watch a word change.</div>
        <div style={{ display: "flex", fontSize: 50, lineHeight: 1.15, fontStyle: "italic", color: GOLD, marginTop: 16 }}>
          {word && unknown ? "not in the vocabulary yet — try another" : "twelve years of English on the web"}
        </div>
      </div>
      <Bars
        level={years.map(() => 0.16)}
        tone={years.map((_, i) => (i < 6 ? "before" : "after"))}
        years={years}
        splitYear={null}
        height={84}
      />
    </Frame>,
    false,
  );
}

export function findingsCard({ words, times, since, last, sum, years, tag, examples }: { examples: string[]; words: number; times: number; since: number; last: number; sum: number[]; years: number[]; tag: string }) {
  const max = Math.max(...sum);
  return respond(
    <Frame tag={tag}>
      <div style={{ display: "flex", flex: 1, alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 590 }}>
          <div style={{ display: "flex", fontSize: 250, lineHeight: 0.9, color: GOLD, letterSpacing: -6 }}>{times.toFixed(1)}×</div>
          <div style={{ display: "flex", fontSize: 60, lineHeight: 1.08, marginTop: 14 }}>{words} words, in {["one", "two", "three", "four", "five"][last - since - 1] ?? last - since} years.</div>
          <div style={{ display: "flex", fontSize: 40, lineHeight: 1.15, fontStyle: "italic", color: "rgba(232,230,224,0.62)", marginTop: 14 }}>
            {examples.join(", ")}… since {since}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, marginLeft: 30 }}>
          <Bars
            level={sum.map((v) => v / max)}
            tone={years.map((y) => (y > since ? "steady" : "past"))}
            years={years}
            splitYear={since}
            height={350}
          />
        </div>
      </div>
    </Frame>,
    true,
  );
}
