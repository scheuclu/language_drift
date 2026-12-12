"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { DATA_BASE } from "@/lib/data-source";

// space_index.json lists every word, most frequent first; it doubles as the
// autocomplete source.
let wordsPromise: Promise<string[]> | null = null;
function loadWords(): Promise<string[]> {
  if (!wordsPromise)
    wordsPromise = fetch(`${DATA_BASE}/space_index.json`)
      .then((r) => r.json())
      .then((d: { words: string[] }) => d.words)
      .catch(() => []);
  return wordsPromise;
}

type Props = { size?: "lg" | "sm"; autoFocus?: boolean; placeholder?: string };

export function WordSearch({ size = "lg", autoFocus, placeholder = "type any word" }: Props) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [words, setWords] = useState<string[]>([]);
  const [sel, setSel] = useState(0);
  const [open, setOpen] = useState(false);
  const [miss, setMiss] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s || !words.length) return [];
    const out: string[] = [];
    for (const w of words) {
      if (w.startsWith(s)) out.push(w);
      if (out.length >= 7) break;
    }
    return out;
  }, [q, words]);

  const go = (w: string) => {
    setOpen(false);
    setQ("");
    router.push(`/w/${encodeURIComponent(w)}`);
  };

  const submit = () => {
    const s = q.trim().toLowerCase();
    if (!s) return;
    const pick = hits[sel] ?? (words.includes(s) ? s : null);
    if (pick) go(pick);
    else setMiss(true);
  };

  const lg = size === "lg";
  return (
    <div ref={box} className="relative w-full">
      <div
        className={`flex items-center gap-3 border bg-white/[0.04] backdrop-blur-md transition-colors focus-within:border-accent/60 ${
          lg ? "rounded-2xl px-5 py-4 border-white/15" : "rounded-full px-4 py-2 border-white/10"
        }`}
      >
        <svg width={lg ? 20 : 15} height={lg ? 20 : 15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted shrink-0" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
        <input
          value={q}
          autoFocus={autoFocus}
          aria-label="Search for a word"
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            loadWords().then(setWords);
          }}
          onChange={(e) => {
            setQ(e.target.value);
            setSel(0);
            setOpen(true);
            setMiss(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
            else if (e.key === "ArrowDown") {
              e.preventDefault();
              setSel((s) => Math.min(s + 1, hits.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setSel((s) => Math.max(s - 1, 0));
            } else if (e.key === "Escape") setOpen(false);
          }}
          className={`flex-1 min-w-0 bg-transparent outline-none placeholder:text-muted ${
            lg ? "font-display text-2xl sm:text-3xl" : "font-mono text-sm"
          }`}
        />
        {lg && (
          <button onClick={submit} className="font-mono text-[11px] uppercase tracking-[0.18em] text-accent hover:text-foreground transition-colors shrink-0">
            follow it →
          </button>
        )}
      </div>
      {open && (hits.length > 0 || miss) && (
        <div className="absolute z-40 left-0 right-0 mt-2 rounded-xl border border-white/10 bg-[#0d0e13]/95 backdrop-blur-xl overflow-hidden shadow-2xl text-left">
          {miss && hits.length === 0 ? (
            <div className="px-4 py-3 font-mono text-xs text-foreground/70">
              “{q.trim()}” isn’t in the vocabulary. Only words seen in at least 11 of the 12 years made it in.
            </div>
          ) : (
            hits.map((w, i) => (
              <button
                key={w}
                onMouseEnter={() => setSel(i)}
                onClick={() => go(w)}
                className={`block w-full text-left px-4 py-2 font-mono text-sm ${
                  i === sel ? "bg-white/[0.07] text-foreground" : "text-foreground/70"
                }`}
              >
                {w}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
