"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BLUE, GOLD, PINK } from "@/components/findings/story/util";
import {
  CLUES,
  NEW_ROUND,
  PUZZLES,
  glyphs,
  guess,
  isKnown,
  msToNextDay,
  pass,
  pickPractice,
  puzzleIndex,
  sameWord,
  shareText,
  stats,
  suggest,
  updateStore,
  useDay,
  useStore,
  type Puzzle,
  type Round,
} from "@/lib/play";

const ALL_YEARS = Array.from({ length: 12 }, (_, i) => 2014 + i);
const span = (y: number[]) => (y[0] === y[1] ? String(y[0]) : `${y[0]}–${String(y[1]).slice(2)}`);

// ── one clue row ────────────────────────────────────────────────────────────
function Clue({
  n,
  label,
  ink,
  open,
  tried,
  children,
}: {
  n: number;
  label: string;
  ink: string;
  open: boolean;
  /** What the player did with this clue: a wrong guess, null for a pass, undefined for nothing yet. */
  tried?: string | null;
  children: React.ReactNode;
}) {
  return (
    <li className="border-t border-white/[0.07] first:border-t-0">
      <div className="flex items-center gap-2.5 px-4 sm:px-7 pt-2.5 sm:pt-4 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.2em]">
        <span
          className="w-2 h-2 rounded-full shrink-0 transition-colors duration-500"
          style={{ background: open ? ink : "rgba(232,230,224,0.16)" }}
        />
        <span className={open ? "text-foreground/60" : "text-foreground/30"}>
          <span className="tabular-nums">{n}</span> · {label}
        </span>
        {tried !== undefined && (
          <span className="ml-auto normal-case tracking-normal text-[11px] sm:text-xs text-foreground/40 truncate">
            {tried === null ? "passed" : <s className="decoration-[#e25a8c]/70">{tried}</s>}
          </span>
        )}
      </div>
      <AnimatePresence initial={false} mode="wait">
        {open ? (
          <motion.div
            key="open"
            initial={{ opacity: 0, y: 10, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            className="px-4 sm:px-7 pt-1 pb-2.5 sm:pb-4"
          >
            {children}
          </motion.div>
        ) : (
          <div key="shut" className="pb-2.5 sm:pb-4" />
        )}
      </AnimatePresence>
    </li>
  );
}

function Company({ words }: { words: string[] }) {
  return (
    <p className="font-display text-[21px] sm:text-[30px] leading-[1.15] flex flex-wrap gap-x-3 sm:gap-x-4">
      {words.map((w, i) => (
        <motion.span
          key={w}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.12 * i }}
        >
          {w}
        </motion.span>
      ))}
    </p>
  );
}

// The twelve years, coloured by which side of the turn they fall on.
function TurnBar({ p }: { p: Puzzle }) {
  return (
    <div>
      <div className="flex items-center gap-1" aria-hidden>
        {ALL_YEARS.map((yr, i) => (
          <motion.span
            key={yr}
            className="h-[5px] sm:h-[6px] flex-1 rounded-full origin-left"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: yr >= p.year ? 0.95 : p.kind === "new" ? 0.18 : 0.6 }}
            transition={{ duration: 0.3, delay: 0.05 * i }}
            style={{ background: yr >= p.year ? BLUE : p.kind === "new" ? "#e8e6e0" : PINK }}
          />
        ))}
      </div>
      <div className="mt-1.5 flex items-center gap-1 font-mono text-[10px] sm:text-[11px] tabular-nums text-foreground/35" aria-hidden>
        {ALL_YEARS.map((yr) => (
          <span key={yr} className={`flex-1 ${yr === p.year ? "text-foreground font-semibold" : ""}`}>
            {yr === p.year ? yr : yr === 2014 || yr === 2025 ? `’${String(yr).slice(2)}` : ""}
          </span>
        ))}
      </div>
      <p className="sr-only">{p.kind === "new" ? `It arrived in ${p.year}.` : `It changed company in ${p.year}.`}</p>
    </div>
  );
}

function Shape({ w }: { w: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="flex items-end gap-[5px] font-display text-[26px] sm:text-[34px] leading-none" aria-hidden>
        <span style={{ color: GOLD }}>{w[0]}</span>
        {Array.from({ length: w.length - 1 }, (_, i) => (
          <motion.i
            key={i}
            className="block w-3 sm:w-4 h-[2px] mb-[5px] rounded-full bg-foreground/40"
            initial={{ opacity: 0, scaleX: 0 }}
            animate={{ opacity: 1, scaleX: 1 }}
            transition={{ duration: 0.25, delay: 0.05 * i }}
          />
        ))}
      </span>
      <span className="font-mono text-xs text-foreground/55">
        starts with “{w[0]}”, {w.length} letters
      </span>
    </p>
  );
}

// ── the guess box ───────────────────────────────────────────────────────────
function GuessBox({ p, round, onGuess, onPass }: { p: Puzzle; round: Round; onGuess: (w: string) => void; onPass: () => void }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [note, setNote] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const tried = useMemo(() => round.tries.filter((t): t is string => t !== null), [round.tries]);
  const hits = useMemo(
    () => suggest(q, tried, round.clue >= CLUES ? { first: p.w[0], length: p.w.length } : undefined),
    [q, tried, round.clue, p.w],
  );
  const last = round.clue >= CLUES;

  const send = (raw: string) => {
    const w = raw.trim().toLowerCase();
    if (!w) return;
    if (tried.some((t) => sameWord(t, w))) return setNote(`You already tried “${w}”.`);
    if (!isKnown(w) && !sameWord(w, p.w)) {
      // A typo should not cost a clue: only words from the list count as a guess.
      if (hits.length) {
        setQ(hits[Math.min(sel, hits.length - 1)]);
        return setNote("Press enter again to guess it.");
      }
      return setNote("Not in the word list. Pick one of the suggestions.");
    }
    setQ("");
    setSel(0);
    setNote("");
    onGuess(w);
    input.current?.focus();
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send(q);
      }}
      className="px-3 sm:px-6 pt-2.5 pb-3 sm:pb-5 border-t border-white/[0.07] bg-white/[0.015]"
    >
      {/* suggestions sit above the input so the on-screen keyboard never hides them */}
      <div className="h-8 mb-1.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar" role="listbox" id="play-hits" aria-label="Suggestions">
        {hits.length > 0 ? (
          hits.map((w, i) => (
            <button
              key={w}
              type="button"
              role="option"
              aria-selected={i === sel}
              tabIndex={-1}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQ(w);
                setSel(i);
                setNote("");
                input.current?.focus();
              }}
              className={`shrink-0 px-3 h-8 rounded-full border font-mono text-[13px] transition-colors ${
                i === sel ? "border-accent/60 bg-accent/10 text-foreground" : "border-white/10 text-foreground/65 hover:text-foreground"
              }`}
            >
              {w}
            </button>
          ))
        ) : (
          <span className="px-1 font-mono text-[11px] text-foreground/40" aria-live="polite">
            {note || (last ? "Last clue. One guess left." : `One guess, then clue ${round.clue + 1} opens.`)}
          </span>
        )}
      </div>
      <div className="flex items-stretch gap-2">
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
            setNote("");
          }}
          onKeyDown={(e) => {
            if (!hits.length) return;
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setSel((s) => (s + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length);
            } else if (e.key === "Tab" && !e.shiftKey && q.trim().toLowerCase() !== hits[sel]) {
              e.preventDefault();
              setQ(hits[sel]);
            }
          }}
          role="combobox"
          aria-expanded={hits.length > 0}
          aria-controls="play-hits"
          aria-autocomplete="list"
          aria-label="Your guess"
          placeholder="your guess"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          className="min-w-0 flex-1 h-12 px-4 rounded-xl bg-black/40 border border-white/12 focus:border-accent/60 outline-none font-mono text-base placeholder:text-foreground/30"
        />
        <button
          type="submit"
          disabled={!q.trim()}
          className="h-12 px-5 rounded-xl bg-accent text-[#1a1206] font-mono text-sm uppercase tracking-wider disabled:opacity-35 transition-opacity"
        >
          guess
        </button>
        <button
          type="button"
          onClick={() => {
            setQ("");
            setNote("");
            onPass();
            if (!last) input.current?.focus();
          }}
          className="h-12 px-3 sm:px-4 rounded-xl border border-white/12 text-foreground/60 hover:text-foreground hover:border-white/30 font-mono text-xs uppercase tracking-wider transition-colors"
        >
          {last ? "give up" : "pass"}
        </button>
      </div>
      {hits.length > 0 && note && (
        <p className="mt-1.5 px-1 font-mono text-[11px] text-foreground/50" aria-live="polite">
          {note}
        </p>
      )}
    </form>
  );
}

// ── after the round ─────────────────────────────────────────────────────────
function Countdown() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(msToNextDay(Date.now()));
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (left === null) return <span className="tabular-nums">--:--:--</span>;
  const s = Math.floor(left / 1000);
  const two = (v: number) => String(v).padStart(2, "0");
  return (
    <span className="tabular-nums">
      {two(Math.floor(s / 3600))}:{two(Math.floor((s % 3600) / 60))}:{two(s % 60)}
    </span>
  );
}

function ShareButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const share = async () => {
    const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    if (touch && navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2400);
  };
  return (
    <button
      type="button"
      onClick={share}
      className="h-12 px-6 rounded-full bg-accent text-[#1a1206] font-mono text-sm uppercase tracking-wider hover:brightness-110 transition"
    >
      <span aria-live="polite">{state === "copied" ? "copied ✓" : state === "failed" ? "could not copy" : "share result"}</span>
    </button>
  );
}

function Result({
  p,
  round,
  label,
  practice,
  streak,
  onPractice,
}: {
  p: Puzzle;
  round: Round;
  label: string;
  practice: boolean;
  streak: number;
  onPractice: () => void;
}) {
  const won = round.status === "won";
  const text = shareText(round, label, practice ? 0 : streak);
  const box = useRef<HTMLDivElement>(null);
  // On a phone the result opens below the fold: bring it into view.
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "nearest" });
  }, []);
  return (
    <motion.div
      ref={box}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="relative px-4 sm:px-7 pt-5 pb-6 sm:pb-8 border-t border-white/[0.07] overflow-hidden"
    >
      {won && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 0.35] }}
          transition={{ duration: 1.6, times: [0, 0.3, 1] }}
          style={{ background: "radial-gradient(70% 90% at 50% 0%, rgba(244,184,96,0.22), transparent 70%)" }}
        />
      )}
      <div className="relative">
        <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.22em]" style={{ color: won ? GOLD : "rgba(232,230,224,0.5)" }} role="status">
          {won ? (round.clue === 1 ? "first clue. remarkable." : `solved on clue ${round.clue} of ${CLUES}`) : "not this time. it was"}
        </p>
        <h2
          className="mt-2 font-display leading-[0.95] tracking-[-0.01em] break-words"
          style={{ fontSize: `clamp(44px, ${Math.min(15, 110 / p.w.length).toFixed(1)}vw, 104px)` }}
          aria-label={p.w}
        >
          {p.w.split("").map((ch, i) => (
            <motion.span
              key={i}
              aria-hidden
              className={`inline-block ${won ? "text-gold-violet" : "text-foreground/85"}`}
              initial={won ? { opacity: 0, y: 28, rotate: -8 } : { opacity: 0 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={won ? { type: "spring", stiffness: 320, damping: 16, delay: 0.15 + 0.06 * i } : { duration: 0.5, delay: 0.04 * i }}
            >
              {ch}
            </motion.span>
          ))}
        </h2>
        <p className="mt-3 text-foreground/75 text-base sm:text-lg leading-relaxed max-w-xl">{p.why}</p>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
          <ShareButton text={text} />
          <Link href={`/w/${encodeURIComponent(p.w)}`} className="font-mono text-sm text-accent hover:underline underline-offset-4">
            its twelve years →
          </Link>
        </div>
        <pre className="mt-4 inline-block rounded-xl border border-white/[0.08] bg-black/30 px-4 py-3 font-mono text-[12px] sm:text-[13px] leading-relaxed text-foreground/70 whitespace-pre-wrap" aria-label="What share copies">
          {text}
        </pre>

        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 font-mono text-xs text-foreground/55">
          <button
            type="button"
            onClick={onPractice}
            className="h-11 px-5 rounded-full border border-white/15 text-foreground/85 hover:border-accent/50 hover:text-accent uppercase tracking-wider transition-colors"
          >
            {practice ? "another one" : "play a practice round"}
          </button>
          <span>
            next daily word in <Countdown />
          </span>
        </div>
      </div>
    </motion.div>
  );
}

function StatsPanel({ s }: { s: ReturnType<typeof stats> }) {
  const max = Math.max(1, ...s.dist);
  const cell = (v: string | number, k: string) => (
    <div>
      <div className="font-display text-4xl sm:text-5xl leading-none tabular-nums">{v}</div>
      <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-foreground/45">{k}</div>
    </div>
  );
  return (
    <div className="panel p-5 sm:p-6">
      <div className="grid grid-cols-3 gap-4">
        {cell(s.streak, "streak")}
        {cell(s.best, "best")}
        {cell(s.played ? `${Math.round((100 * s.won) / s.played)}%` : "–", `of ${s.played} solved`)}
      </div>
      <div className="mt-5 space-y-1.5" role="img" aria-label={`Solved on clue one to four: ${s.dist.slice(0, CLUES).join(", ")}. Missed: ${s.dist[CLUES]}.`}>
        {s.dist.map((v, i) => (
          <div key={i} className="flex items-center gap-2.5 font-mono text-[11px] text-foreground/55">
            <span className="w-12 shrink-0">{i < CLUES ? `clue ${i + 1}` : "missed"}</span>
            <span className="flex-1 h-2 rounded-full bg-white/[0.05] overflow-hidden">
              <motion.span
                className="block h-full rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${(100 * v) / max}%` }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                style={{ background: i < CLUES ? BLUE : PINK, opacity: i < CLUES ? 1 - 0.17 * i : 0.8 }}
              />
            </span>
            <span className="w-5 text-right tabular-nums">{v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── the board ───────────────────────────────────────────────────────────────
function Board({
  p,
  round,
  label,
  practice,
  streak,
  onGuess,
  onPass,
  onPractice,
}: {
  p: Puzzle;
  round: Round;
  label: string;
  practice: boolean;
  streak: number;
  onGuess: (w: string) => void;
  onPass: () => void;
  onPractice: () => void;
}) {
  const over = round.status !== "playing";
  const open = (n: number) => over || round.clue >= n;
  return (
    <div className="stage">
      <ol>
        <Clue n={1} label={`its company now · ${span(p.nowYears)}`} ink={BLUE} open tried={round.tries[0]}>
          <Company words={p.now} />
        </Clue>
        <Clue n={2} label={`its company then · ${span(p.thenYears)}`} ink={PINK} open={open(2)} tried={round.tries[1]}>
          {p.kind === "new" ? (
            <p className="font-display text-[21px] sm:text-[30px] leading-[1.15] text-foreground/55 italic">none. The word was not in use.</p>
          ) : (
            <Company words={p.then} />
          )}
        </Clue>
        <Clue n={3} label={p.kind === "new" ? "the year it arrived" : "the year it switched"} ink={GOLD} open={open(3)} tried={round.tries[2]}>
          <TurnBar p={p} />
        </Clue>
        <Clue n={4} label="its shape" ink={GOLD} open={open(4)} tried={round.tries[3]}>
          <Shape w={p.w} />
        </Clue>
      </ol>
      {over ? (
        <Result p={p} round={round} label={label} practice={practice} streak={streak} onPractice={onPractice} />
      ) : (
        <GuessBox p={p} round={round} onGuess={onGuess} onPass={onPass} />
      )}
    </div>
  );
}

export function Game() {
  const store = useStore();
  const today = useDay();
  // A practice round lives in memory only; it never touches the streak.
  const [practice, setPractice] = useState<{ idx: number; n: number; round: Round } | null>(null);

  const ready = store !== null && today !== null;
  const day = today?.day ?? 1;
  const daily = store?.days[String(day)] ?? NEW_ROUND;
  const p = PUZZLES[practice ? practice.idx : puzzleIndex(day)];
  const round = practice ? practice.round : daily;
  const s = store ? stats(store, day) : null;
  const label = practice ? "practice" : `#${day}`;

  const apply = (fn: (r: Round) => Round) => {
    if (practice) setPractice({ ...practice, round: fn(practice.round) });
    else updateStore((st) => ({ ...st, days: { ...st.days, [String(day)]: fn(st.days[String(day)] ?? NEW_ROUND) } }));
  };
  const startPractice = () => {
    if (!store) return;
    const idx = pickPractice(store, day);
    updateStore((st) => ({ ...st, practiced: st.practiced.length >= PUZZLES.length - 40 ? [idx] : [...st.practiced, idx] }));
    setPractice({ idx, n: (practice?.n ?? 0) + 1, round: NEW_ROUND });
    window.scrollTo({ top: 0 });
  };

  return (
    <main className="flex-1 pt-[4.25rem] sm:pt-28 pb-16 sm:pb-24">
      <section className="page grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] gap-x-14 gap-y-4 lg:items-start">
        <div className="lg:sticky lg:top-28">
          <div className="flex flex-wrap items-center gap-2">
            <span className="kicker">
              <span className="kicker-dot" />
              {practice ? `practice · round ${practice.n}` : ready ? `daily · no. ${day}` : "daily"}
            </span>
            {today?.test && !practice && (
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#e25a8c] border border-[#e25a8c]/40 rounded-full px-2.5 py-1">
                test day, not today’s word
              </span>
            )}
            {practice && (
              <button
                type="button"
                onClick={() => setPractice(null)}
                className="font-mono text-[11px] uppercase tracking-[0.16em] text-foreground/60 hover:text-accent underline underline-offset-4"
              >
                back to today
              </button>
            )}
          </div>
          <h1 className="mt-3 sm:mt-6 font-display text-[30px] sm:text-6xl xl:text-7xl leading-[0.98] tracking-[-0.015em]">
            Which word <em className="text-gold-violet">changed company?</em>
          </h1>
          <p className="mt-4 hidden sm:block text-foreground/65 text-lg leading-relaxed">
            One word a day, the same for everyone. It kept one kind of company on the web in 2014 and keeps another now.
            Four clues, one guess per clue. The fewer clues you open, the better.
          </p>
          {s && s.played > 0 && (
            <div className="mt-8 hidden lg:block">
              <StatsPanel s={s} />
            </div>
          )}
        </div>

        <div className="min-w-0">
          {ready ? (
            <Board
              key={practice ? `p${practice.n}` : `d${day}`}
              p={p}
              round={round}
              label={label}
              practice={!!practice}
              streak={s?.streak ?? 0}
              onGuess={(w) => apply((r) => guess(r, p, w))}
              onPass={() => apply(pass)}
              onPractice={startPractice}
            />
          ) : (
            <div className="stage h-[22rem]" aria-busy="true" />
          )}
          <p className="mt-3 sm:hidden text-foreground/50 text-[13px] leading-relaxed">
            One word a day. Four clues, one guess per clue. Fewer clues is better.
          </p>
          {s && s.played > 0 && (
            <div className="mt-6 lg:hidden">
              <StatsPanel s={s} />
            </div>
          )}
          {ready && round.status === "playing" && !practice && (
            <p className="mt-4 font-mono text-[11px] text-foreground/40">
              Clues are computed from word embeddings of the web, one model per year. Result so far: {glyphs(round)}
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
