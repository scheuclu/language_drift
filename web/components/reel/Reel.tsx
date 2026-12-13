"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { CARDS, cardPath, cardWord } from "@/lib/reel";
import { useReducedMotion } from "@/components/findings/story/useYearPlayer";
import { CardView } from "./cards";

const TAP_MS = 280; // a press shorter than this is a tap; longer is a hold (pause)
const N = CARDS.length;

const isControl = (t: EventTarget | null) => t instanceof Element && !!t.closest("a,button,input");

/**
 * A full-screen, tap-through sequence. Cards advance by themselves; tap or
 * click the right side to skip, the left to go back, press and hold to pause.
 * With reduced motion nothing advances by itself and every card is drawn complete.
 */
export function Reel({ start }: { start: number }) {
  const still = useReducedMotion();
  const [i, setI] = useState(start);
  const [run, setRun] = useState(0); // bumps to replay a card from its start
  const [held, setHeld] = useState(false);
  const [stopped, setStopped] = useState(false); // paused with the space bar or the button
  const [copied, setCopied] = useState(false);
  const fill = useRef<HTMLSpanElement>(null);
  const elapsed = useRef(0);
  const press = useRef<{ t: number; x: number } | null>(null);
  const card = CARDS[i];
  const word = cardWord(card);
  const paused = held || stopped;

  const go = useCallback((n: number) => {
    const to = Math.max(0, Math.min(N - 1, n));
    setI(to);
    setRun((r) => r + 1);
    setCopied(false);
    // Each card has its own address, so the one on screen can be shared.
    window.history.replaceState(null, "", cardPath(to));
  }, []);

  // restart the clock whenever a card (re)starts
  useEffect(() => {
    elapsed.current = 0;
    if (fill.current) fill.current.style.transform = "scaleX(0)";
  }, [i, run]);

  useEffect(() => {
    const ms = CARDS[i].ms;
    if (!ms || still || paused) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      elapsed.current += Math.min(now - last, 100); // a hidden tab does not run the clock
      last = now;
      const p = Math.min(1, elapsed.current / ms);
      if (fill.current) fill.current.style.transform = `scaleX(${p})`;
      if (p >= 1) go(i + 1);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [i, run, still, paused, go]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowRight") go(i + 1);
      else if (e.key === "ArrowLeft") go(i - 1);
      else if (e.key === " " && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) {
        e.preventDefault();
        setStopped((s) => !s);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [i, go]);

  const share = async () => {
    const url = window.location.origin + cardPath(i);
    const title = `${card.share} — WordDrift`;
    setStopped(true);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, url });
        setStopped(false);
        return;
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setStopped(false);
        return;
      }
      // sharing is unavailable here: fall through and copy
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      window.prompt("Copy this link", url);
    }
    setStopped(false);
  };

  const auto = !still && card.ms > 0;

  return (
    <main
      className="fixed inset-0 z-[60] bg-background overflow-hidden select-none flex flex-col"
      style={{ touchAction: "manipulation", WebkitTouchCallout: "none" }}
      onContextMenu={(e) => !isControl(e.target) && e.preventDefault()}
      onPointerDown={(e) => {
        if (isControl(e.target) || (e.pointerType === "mouse" && e.button !== 0)) return;
        press.current = { t: performance.now(), x: e.clientX };
        setHeld(true);
      }}
      onPointerUp={(e) => {
        const p = press.current;
        press.current = null;
        setHeld(false);
        if (!p || performance.now() - p.t > TAP_MS) return;
        go(e.clientX < window.innerWidth * 0.3 ? i - 1 : i + 1);
      }}
      onPointerCancel={() => {
        press.current = null;
        setHeld(false);
      }}
      onPointerLeave={() => {
        press.current = null;
        setHeld(false);
      }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="aurora aurora-a" style={{ top: "-14%", left: "-10%", width: "min(70vw,560px)", aspectRatio: "1", background: "radial-gradient(circle, rgba(244,184,96,0.13), transparent 70%)" }} />
        <div className="aurora aurora-b" style={{ bottom: "-18%", right: "-12%", width: "min(80vw,620px)", aspectRatio: "1", background: "radial-gradient(circle, rgba(139,108,255,0.14), transparent 70%)" }} />
      </div>

      {/* progress: one segment per card */}
      <div className="relative z-10 w-full max-w-[720px] mx-auto px-4 sm:px-6" style={{ paddingTop: "max(12px, env(safe-area-inset-top))" }}>
        <div className="flex gap-1" role="progressbar" aria-label="Card" aria-valuemin={1} aria-valuemax={N} aria-valuenow={i + 1}>
          {CARDS.map((_, j) => (
            <span key={j} className="h-[3px] flex-1 rounded-full bg-white/15 overflow-hidden">
              {j < i || (j === i && !auto) ? (
                <span className="block h-full w-full bg-foreground/90" />
              ) : j === i ? (
                <span ref={fill} className="block h-full w-full bg-foreground/90 origin-left" style={{ transform: "scaleX(0)" }} />
              ) : null}
            </span>
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <Link href="/" className="font-display text-lg leading-none flex items-baseline gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-accent shadow-[0_0_8px_1px_rgba(244,184,96,0.7)]" />
            WordDrift
          </Link>
          <div className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-[0.16em] text-foreground/55">
            {auto && (
              <button
                type="button"
                onClick={() => setStopped((s) => !s)}
                aria-pressed={stopped}
                className="px-2.5 py-2 rounded-full hover:text-foreground transition-colors"
                style={{ color: paused ? "#f4b860" : undefined }}
              >
                {stopped ? "▶ play" : held ? "❙❙ paused" : "❙❙ pause"}
              </button>
            )}
            <span className="tabular-nums px-1">
              {i + 1} / {N}
            </span>
            <Link href="/" aria-label="Close" className="px-2.5 py-2 text-base leading-none rounded-full hover:text-foreground transition-colors">
              ✕
            </Link>
          </div>
        </div>
      </div>

      {/* the card */}
      <div className="relative z-10 flex-1 min-h-0 w-full max-w-[720px] lg:max-w-[820px] mx-auto px-6 sm:px-8 flex items-center">
        <motion.div
          key={`${i}-${run}`}
          className="w-full"
          initial={still ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          <CardView card={card} still={still} onReplay={() => go(0)} />
        </motion.div>
      </div>

      {/* desktop: visible arrows, since there is no thumb to guess with */}
      <button
        type="button"
        aria-label="Previous card"
        onClick={() => go(i - 1)}
        disabled={i === 0}
        className="hidden md:flex absolute z-20 left-6 lg:left-12 top-1/2 -translate-y-1/2 w-12 h-12 items-center justify-center rounded-full border border-white/15 text-xl text-foreground/70 hover:text-accent hover:border-accent/40 transition-colors disabled:opacity-0"
      >
        ←
      </button>
      <button
        type="button"
        aria-label="Next card"
        onClick={() => go(i + 1)}
        disabled={i === N - 1}
        className="hidden md:flex absolute z-20 right-6 lg:right-12 top-1/2 -translate-y-1/2 w-12 h-12 items-center justify-center rounded-full border border-white/15 text-xl text-foreground/70 hover:text-accent hover:border-accent/40 transition-colors disabled:opacity-0"
      >
        →
      </button>

      {/* this card's word, and sharing */}
      <div
        className="relative z-10 w-full max-w-[720px] mx-auto px-4 sm:px-6 pt-2 flex items-center justify-between gap-3 font-mono text-[11px] sm:text-xs uppercase tracking-[0.16em]"
        style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}
      >
        {word ? (
          <Link href={`/w/${encodeURIComponent(word)}`} className="px-3 py-2.5 rounded-full whitespace-nowrap text-accent hover:text-foreground transition-colors">
            see “{word}” →
          </Link>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={share}
          className={`px-4 py-2.5 rounded-full border whitespace-nowrap transition-colors ${
            copied ? "border-accent/60 bg-accent/10 text-foreground" : "border-white/15 text-foreground/75 hover:text-accent hover:border-accent/40"
          }`}
        >
          <span aria-live="polite">{copied ? "✓ link copied" : "share this card"}</span>
        </button>
      </div>
    </main>
  );
}
