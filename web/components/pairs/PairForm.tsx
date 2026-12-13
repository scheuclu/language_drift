"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { pairHref } from "@/lib/pair";

type Props = { a?: string; b?: string; size?: "lg" | "sm" };

/** Two words in, one comparison out. Unknown words are reported by the page it leads to. */
export function PairForm({ a = "", b = "", size = "lg" }: Props) {
  const router = useRouter();
  const [wa, setA] = useState(a);
  const [wb, setB] = useState(b);
  const clean = (s: string) => s.trim().toLowerCase();
  const ready = clean(wa) !== "" && clean(wb) !== "" && clean(wa) !== clean(wb);
  const lg = size === "lg";
  const field = `min-w-0 w-full bg-white/[0.04] border border-white/15 outline-none focus:border-accent/60 transition-colors placeholder:text-muted ${
    lg ? "rounded-2xl px-5 py-3.5 font-display text-2xl sm:text-3xl" : "rounded-full px-4 py-2 font-mono text-sm"
  }`;
  const input = (value: string, set: (s: string) => void, label: string, placeholder: string) => (
    <input
      value={value}
      onChange={(e) => set(e.target.value)}
      aria-label={label}
      placeholder={placeholder}
      spellCheck={false}
      autoCapitalize="none"
      autoCorrect="off"
      className={field}
    />
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) router.push(pairHref(clean(wa), clean(wb)));
      }}
      className={`grid items-center gap-3 ${lg ? "sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"}`}
    >
      {input(wa, setA, "First word", "one word")}
      {lg && <span className="hidden sm:block font-display text-3xl text-foreground/40">&amp;</span>}
      {input(wb, setB, "Second word", "another")}
      <button
        type="submit"
        disabled={!ready}
        className={`font-mono uppercase tracking-[0.18em] text-accent hover:text-foreground disabled:text-foreground/30 transition-colors shrink-0 text-left ${
          lg ? "text-[11px] sm:pl-2 py-2" : "text-[10px] px-1"
        }`}
      >
        compare →
      </button>
    </form>
  );
}
