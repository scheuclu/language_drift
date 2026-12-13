"use client";

import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Share } from "@/components/Share";
import { useWidth } from "@/components/journey/useSize";
import { loadWord } from "@/lib/data";
import { related } from "@/lib/journey";
import { inVocabulary } from "@/lib/vectors";
import {
  BAND,
  COUNTS,
  GALLERY,
  HELD,
  K,
  NAME_MIN,
  VALIDATION,
  YEARS,
  clean,
  lookup,
  similar,
  verdict,
  type NameEntry,
} from "@/lib/names";

const GOLD = "#f4b860";
const PINK = "#e25a8c";
const BLUE = "#3d9ee0";
const GREY = "#7d7f8a";
const TRY = ["alexa", "donald", "claude", "karen", "irma", "harry", "grace"];
const LAST = YEARS.length - 1;

/** Colour of one year's bar: gold while the word sits among names, blue while it keeps other company. */
function ink(c: number | null): string {
  if (c === null) return GREY;
  return c >= NAME_MIN ? GOLD : BLUE;
}

/** Twelve years of name-ness: bars from zero, with the range most names sit in drawn behind. */
function Strip({ e }: { e: NameEntry }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const still = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const small = w < 520;
  const H = small ? 190 : 250;
  const top = 26;
  const bottom = 26;
  const left = small ? 22 : 30;
  const slot = Math.max((w - left) / YEARS.length, 1);
  const bar = Math.min(slot * 0.62, 54);
  const y = (v: number) => top + (1 - v / K) * (H - top - bottom);
  const cx = (i: number) => left + slot * (i + 0.5);
  const band = [
    ...BAND.hi.map((v, i) => `${i === 0 ? left : i === LAST ? w : cx(i)},${y(v)}`),
    ...BAND.lo.map((v, i) => `${i === 0 ? left : i === LAST ? w : cx(i)},${y(v)}`).reverse(),
  ].join(" ");
  const shown = hover ?? LAST;
  const c = e.counts[shown];
  return (
    <div>
      <div ref={ref} style={{ height: H }} onPointerLeave={() => setHover(null)}>
        {w > 0 && (
          <svg
            width={w}
            height={H}
            role="img"
            className="block touch-pan-y"
            aria-label={`Given names among the ${K} nearest neighbours of ${e.w}, by year: ${YEARS.map((yr, i) => `${yr} ${e.counts[i] ?? "too rare"}`).join(", ")}.`}
          >
            <polygon points={band} fill="rgba(232,230,224,0.08)" />
            {[0, K].map((g) => (
              <g key={g}>
                <line x1={left} x2={w} y1={y(g)} y2={y(g)} stroke={g === 0 ? "rgba(232,230,224,0.3)" : "rgba(232,230,224,0.08)"} />
                <text x={left - 6} y={y(g) + 4} textAnchor="end" fontSize={10} className="fill-foreground/45 font-mono">
                  {g}
                </text>
              </g>
            ))}
            {e.counts.map((v, i) => {
              const h = v === null ? 0 : Math.max(y(0) - y(v), 2);
              const on = shown === i;
              return (
                <g key={`${e.w}-${i}`} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
                  <rect x={left + slot * i} y={0} width={slot} height={H} fill="transparent" />
                  {v === null ? (
                    <line x1={cx(i) - bar / 2} x2={cx(i) + bar / 2} y1={y(0) - 6} y2={y(0) - 6} stroke={GREY} strokeDasharray="2 3" />
                  ) : (
                    <motion.rect
                      x={cx(i) - bar / 2}
                      width={bar}
                      rx={3}
                      fill={ink(v)}
                      opacity={on ? 1 : 0.82}
                      initial={still ? false : { y: y(0), height: 0 }}
                      animate={{ y: y(0) - h, height: h }}
                      transition={{ duration: 0.5, delay: 0.25 + i * 0.045, ease: "easeOut" }}
                    />
                  )}
                  <text
                    x={cx(i)}
                    y={(v === null ? y(0) - 6 : y(0) - h) - 6}
                    textAnchor="middle"
                    fontSize={small ? 10 : 12}
                    className={`font-mono ${on ? "fill-foreground" : "fill-foreground/60"}`}
                  >
                    {v ?? "–"}
                  </text>
                  <text x={cx(i)} y={H - 6} textAnchor="middle" fontSize={small ? 10 : 11} className={`font-mono ${on ? "fill-foreground" : "fill-foreground/45"}`}>
                    {small ? `’${String(YEARS[i]).slice(2)}` : YEARS[i]}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
      <p className="mt-3 font-mono text-xs sm:text-[13px] text-foreground/70 min-h-[2.5em]" aria-live="polite">
        <span className="text-foreground">{YEARS[shown]}</span> ·{" "}
        {c === null
          ? "used less than once in five million words: too rare to place"
          : `${c} of the ${K} words closest to “${e.w}” ${shown === LAST ? "are" : "were"} given names`}
      </p>
    </div>
  );
}

function Mini({ e }: { e: NameEntry }) {
  return (
    <div aria-hidden className="flex items-end gap-[3px] h-7">
      {e.counts.map((c, i) => (
        <span key={i} className="flex-1 rounded-[2px]" style={{ height: `${Math.max(((c ?? 0) / K) * 100, 6)}%`, background: ink(c), opacity: 0.9 }} />
      ))}
    </div>
  );
}

function Beside({ label, color, ws }: { label: string; color: string; ws: string[] }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/50">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
        {label}
      </div>
      <div className="mt-2 font-display text-2xl sm:text-3xl leading-tight break-words">{ws.length ? ws.join(", ") : <span className="text-foreground/35">…</span>}</div>
    </div>
  );
}

type Remote = { name: string; vocab: boolean | null; then: string[]; now: string[] };

/** Neighbours and vocabulary membership from the site's data store, for names whose JSON entry has none. */
function useRemote(name: string, needed: boolean): Remote | null {
  const [remote, setRemote] = useState<Remote | null>(null);
  useEffect(() => {
    if (!name || !needed) return;
    let live = true;
    (async () => {
      const [vocab, word] = await Promise.all([inVocabulary(name).catch(() => null), loadWord(name)]);
      const pick = (yi: number) => {
        const out: string[] = [];
        for (const [w] of word?.n[yi] ?? []) {
          if (w.length < 3 || related(w, name) || out.some((o) => related(w, o))) continue;
          out.push(w);
          if (out.length === 4) break;
        }
        return out;
      };
      if (live) setRemote({ name, vocab, then: pick(0), now: pick((word?.y.length ?? 1) - 1) });
    })();
    return () => {
      live = false;
    };
  }, [name, needed]);
  return remote && remote.name === name ? remote : null;
}

function Result({ name, go }: { name: string; go: (n: string) => void }) {
  const e = lookup(name);
  const embedded = !!e && (e.then.length > 0 || e.now.length > 0) && e.code !== "w";
  const remote = useRemote(name, !embedded);
  const still = useReducedMotion();
  const reveal = {
    initial: still ? false : ({ opacity: 0, y: 22, filter: "blur(10px)" } as const),
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    transition: { duration: 0.7, ease: "easeOut" } as const,
  };

  if (!e) {
    const known = remote?.vocab;
    const tries = known === false ? similar(name) : [];
    return (
      <motion.div key={name} {...reveal} className="stage p-6 sm:p-10 lg:p-14" data-verdict={remote ? (known ? "none" : known === false ? "missing" : "unknown") : "loading"}>
        <div className="eyebrow">“{name}” on the web</div>
        <h2 className="mt-6 font-display text-[clamp(40px,7vw,104px)] leading-[0.95] tracking-[-0.02em]">
          {!remote ? <span className="text-foreground/40">Looking…</span> : known === false ? "Not common enough to measure." : "Not a first name here."}
        </h2>
        {remote && (
          <p className="mt-6 text-foreground/70 text-base sm:text-xl leading-relaxed max-w-3xl">
            {known === false ? (
              <>“{name}” is not among the 52,788 words the web used often enough to place. That says nothing about the name, only that the sample is too thin.</>
            ) : (
              <>
                In 2014–16 “{name}” did not sit among given names on the web, and it is not on the list of first names this page follows. Surnames are not
                followed.{" "}
                {known && (
                  <Link href={`/w/${encodeURIComponent(name)}`} className="text-accent hover:underline underline-offset-4 whitespace-nowrap">
                    Its word page →
                  </Link>
                )}
              </>
            )}
          </p>
        )}
        {remote && known !== true && (
          <div className="mt-7 flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/45 mr-1">{tries.length ? "close to it" : "try"}</span>
            {(tries.length ? tries : TRY.slice(0, 5)).map((t) => (
              <button key={t} onClick={() => go(t)} className="px-3.5 py-1.5 rounded-full border border-white/10 font-mono text-xs text-foreground/75 hover:text-accent hover:border-accent/40 transition-colors">
                {t}
              </button>
            ))}
          </div>
        )}
      </motion.div>
    );
  }

  const v = verdict(e);
  const toneInk = v.tone === "left" ? PINK : GOLD;
  const then = embedded ? e.then : (remote?.then ?? []);
  const now = embedded || e.code === "w" ? e.now : (remote?.now ?? []);
  const nowYear = e.dip || YEARS[LAST];
  return (
    <motion.div key={name} {...reveal} className="stage p-6 sm:p-10 lg:p-14" data-verdict={e.code}>
      <div className="eyebrow">“{e.w}” on the web</div>
      <h2 className="mt-6 font-display text-[clamp(44px,8.4vw,128px)] leading-[0.92] tracking-[-0.02em]" data-head>
        {v.year ? (
          <>
            {v.head}{" "}
            <span style={{ color: toneInk }} className="tabular-nums">
              {v.year}
            </span>
            {v.tail ? <span className="text-foreground/45">, {v.tail}</span> : null}.
          </>
        ) : v.tone === "held" ? (
          <>
            Still a <em className="text-gold-violet">name.</em>
          </>
        ) : (
          v.head
        )}
      </h2>
      <p className="mt-6 text-foreground/75 text-base sm:text-xl leading-relaxed max-w-3xl">{v.line}</p>

      <div className="mt-9 sm:mt-12">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.2em] text-foreground/50 mb-3">
          <span>given names among its {K} nearest neighbours</span>
          <span className="flex items-center gap-2 normal-case tracking-normal text-[11px] sm:text-xs">
            <span className="inline-block w-2 h-2 rounded-full" style={{ background: GOLD }} />
            among names
            <span className="inline-block w-2 h-2 rounded-full ml-2" style={{ background: BLUE }} />
            other company
          </span>
          <span className="flex items-center gap-2 normal-case tracking-normal text-[11px] sm:text-xs">
            <span className="inline-block w-5 h-3 rounded-sm border border-white/10" style={{ background: "rgba(232,230,224,0.1)" }} />
            where nine names in ten sit
          </span>
        </div>
        <Strip e={e} />
      </div>

      <div className="mt-8 grid sm:grid-cols-2 gap-x-12 gap-y-7">
        <Beside label={`${YEARS[0]} · beside`} color={e.code === "n" || e.code === "w" ? BLUE : GOLD} ws={then} />
        <Beside label={`${nowYear} · beside`} color={"srn".includes(e.code) ? GOLD : BLUE} ws={now} />
      </div>

      <div className="mt-9 sm:mt-11 pt-7 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <Share path={`/names/${e.w}`} line={v.share} image={`/names/${e.w}/opengraph-image`} />
        <Link href={`/w/${encodeURIComponent(e.w)}`} className="font-mono text-xs uppercase tracking-[0.16em] text-foreground/60 hover:text-accent transition-colors whitespace-nowrap">
          full word page →
        </Link>
      </div>
    </motion.div>
  );
}

function Card({ w, group, go }: { w: string; group: string; go: (n: string) => void }) {
  const e = lookup(w);
  if (!e) return null;
  const back = group === "back";
  const ws = (back ? e.then : e.now).slice(0, 3);
  return (
    <button onClick={() => go(w)} className="group panel text-left p-5 sm:p-6 hover:border-accent/40 transition-colors min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-display text-4xl sm:text-5xl leading-none group-hover:text-accent transition-colors break-words min-w-0">{w}</span>
        <span className="font-mono text-sm tabular-nums shrink-0" style={{ color: e.year ? (back ? GOLD : PINK) : GREY }}>
          {e.year ? (e.code === "b" ? `${e.year}, back` : e.year) : "fading"}
        </span>
      </div>
      <div className="mt-3 font-mono text-xs sm:text-[13px] leading-relaxed text-foreground/75">
        <span className="inline-block w-1.5 h-1.5 rounded-full mr-2 align-middle" style={{ background: BLUE }} />
        {back ? "was beside " : ""}
        {ws.join(", ")}
      </div>
      <div className="mt-4">
        <Mini e={e} />
      </div>
    </button>
  );
}

export function NamesView({ initial = "" }: { initial?: string }) {
  const pathname = usePathname();
  const seg = pathname.split("/")[2];
  let name = initial;
  if (pathname.startsWith("/names")) {
    try {
      name = clean(decodeURIComponent(seg ?? ""));
    } catch {
      name = clean(seg ?? "");
    }
  }
  const [draft, setDraft] = useState<string | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const still = useReducedMotion();

  const go = (raw: string) => {
    const n = clean(raw);
    setDraft(null);
    if (n === name) return;
    window.history.pushState(null, "", n ? `/names/${n}` : "/names");
    requestAnimationFrame(() => {
      const el = resultRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.top < 70 || r.top > window.innerHeight * 0.55) window.scrollTo({ top: window.scrollY + r.top - 96, behavior: still ? "auto" : "smooth" });
    });
  };

  // The server sets the title for a deep link; keep it true after a lookup made in the page.
  useEffect(() => {
    const e = name ? lookup(name) : null;
    document.title = e ? `${verdict(e).title} — WordDrift` : name ? `Is “${name}” still a name? — WordDrift` : "Is your name still a name? — WordDrift";
  }, [name]);

  const were = (["s", "t", "x", "b", "y", "d", "r"] as const).reduce((n, c) => n + (COUNTS[c] ?? 0), 0);
  const taken = (COUNTS.t ?? 0) + (COUNTS.x ?? 0);
  const borrowed = (COUNTS.b ?? 0) + (COUNTS.y ?? 0);

  return (
    <main className="flex-1 pt-28 sm:pt-36 pb-24">
      <section className="page">
        <span className="kicker">
          <span className="kicker-dot" />
          names · 2014 → 2025
        </span>
        <h1 className="mt-6 font-display text-[clamp(44px,8vw,124px)] leading-[0.92] tracking-[-0.02em] max-w-5xl">
          Is your name still a <em className="text-gold-violet">name?</em>
        </h1>
        <p className="mt-6 text-foreground/65 text-base sm:text-xl leading-relaxed max-w-2xl">
          In 2014 “alexa” sat beside nicole, jessica and lauren. By 2017 it sat beside siri and bluetooth. This is about the company a word keeps on the
          web, not about the people called that.
        </p>

        <form
          className="mt-9 sm:mt-11 flex items-stretch gap-3 max-w-2xl"
          onSubmit={(ev) => {
            ev.preventDefault();
            go(draft ?? name);
          }}
        >
          <input
            value={draft ?? name}
            onChange={(ev) => setDraft(ev.target.value)}
            placeholder="type a first name"
            aria-label="A first name"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
            className="flex-1 min-w-0 rounded-2xl border border-white/15 bg-white/[0.03] px-5 sm:px-7 py-4 sm:py-5 font-display text-3xl sm:text-5xl leading-none lowercase placeholder:text-foreground/30 focus:outline-none focus:border-accent/60 transition-colors"
          />
          <button type="submit" className="shrink-0 rounded-2xl bg-accent text-background px-5 sm:px-8 font-mono text-xs sm:text-sm uppercase tracking-[0.18em] hover:brightness-110 transition">
            ask
          </button>
        </form>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/45 mr-1">or try</span>
          {TRY.map((t) => (
            <button
              key={t}
              onClick={() => go(t)}
              aria-pressed={t === name}
              className={`px-3.5 py-1.5 rounded-full border font-mono text-xs transition-colors ${t === name ? "border-accent/60 bg-accent/10 text-foreground" : "border-white/10 text-foreground/70 hover:text-accent hover:border-accent/40"}`}
            >
              {t}
            </button>
          ))}
        </div>

        <div ref={resultRef} className="mt-10 sm:mt-14">
          {name && <Result key={name} name={name} go={go} />}
        </div>
      </section>

      <section className="page mt-24 sm:mt-32">
        <div className="hairline mb-14 sm:mb-20" />
        <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] gap-x-16 gap-y-5 lg:items-end">
          <h2 className="font-display text-[clamp(38px,6vw,92px)] leading-[0.95] tracking-[-0.015em]">
            Who took <em className="text-gold-violet">them.</em>
          </h2>
          <p className="text-foreground/65 text-base sm:text-lg leading-relaxed lg:pb-2">
            Of {were.toLocaleString("en-US")} first names that sat among names in 2014–16, {(COUNTS.s ?? 0).toLocaleString("en-US")} still do. {taken} were
            taken in a year we can name, {borrowed} were borrowed and returned, {COUNTS.d ?? 0} are fading. These are the clearest.
          </p>
        </div>

        {GALLERY.map((g, gi) => (
          <div key={g.id} className="mt-14 sm:mt-20">
            <div className="eyebrow">
              <b>{String(gi + 1).padStart(2, "0")}</b> {g.title}
            </div>
            <p className="mt-4 text-foreground/60 text-sm sm:text-base max-w-2xl">{g.note}</p>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {g.words.map((w) => (
                <Card key={w} w={w} group={g.id} go={go} />
              ))}
            </div>
          </div>
        ))}

        <div className="mt-14 sm:mt-20">
          <div className="eyebrow">
            <b>{String(GALLERY.length + 1).padStart(2, "0")}</b> Names that held
          </div>
          <p className="mt-4 text-foreground/60 text-sm sm:text-base max-w-2xl">
            Against expectation. An insult, a meme, a scandal or a storm went by, and the word stayed among names every year.
          </p>
          <div className="mt-6 flex flex-wrap gap-x-7 gap-y-3">
            {HELD.map((w) => (
              <button key={w} onClick={() => go(w)} className="font-display text-3xl sm:text-5xl leading-tight hover:text-accent transition-colors">
                {w}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="page mt-24 sm:mt-32">
        <div className="hairline mb-14 sm:mb-20" />
        <div className="grid md:grid-cols-3 gap-10 md:gap-14">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">how it is measured</div>
            <p className="text-foreground/70 sm:text-lg leading-relaxed">
              For each year, take the {K} words closest to a word and count the given names among them, from a list of {VALIDATION.lexicon.toLocaleString("en-US")}.
              A name is taken when that count falls to two fifths of its 2014–16 level and stays there.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">does it know a name</div>
            <p className="text-foreground/70 sm:text-lg leading-relaxed">
              Names held out of the list score {Math.round(VALIDATION.heldMedian)} of {K} at the median. {VALIDATION.ordinaryN} ordinary words score{" "}
              {Math.round(VALIDATION.ordinaryMedian)}, and none above {Math.ceil(VALIDATION.ordinaryMax)}. Common surnames score about {Math.round(VALIDATION.surnameMedian)}.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">what it cannot say</div>
            <p className="text-foreground/70 sm:text-lg leading-relaxed">
              Nothing about how many people carry a name. The list leans English, so names from elsewhere score lower than they should. A rare name
              wobbles by up to 11 of {K} from one year to the next; a verdict has to clear that.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
