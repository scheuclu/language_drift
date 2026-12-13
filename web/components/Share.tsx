"use client";

import { useEffect, useState } from "react";
import { SITE_URL } from "@/lib/card";

// One share control: the system share sheet where the browser has one,
// otherwise the line and the link go to the clipboard. Nothing leaves the
// page unless the visitor sends it.
export function Share({ path, line, image, quiet = false }: { path: string; line: string; image?: string; quiet?: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const url = `${SITE_URL}${path}`;

  useEffect(() => {
    if (state === "idle") return;
    const t = window.setTimeout(() => setState("idle"), 2200);
    return () => window.clearTimeout(t);
  }, [state]);

  const share = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: line, url });
        return;
      } catch (e) {
        if ((e as DOMException)?.name === "AbortError") return; // the visitor closed the sheet
      }
    }
    try {
      await navigator.clipboard.writeText(`${line} ${url}`);
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  const pill =
    "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.16em] transition-colors";
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      {!quiet && <p className="font-mono text-xs sm:text-[13px] text-foreground/60 leading-relaxed">{line}</p>}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={share}
          data-share
          className={`${pill} ${state === "copied" ? "border-accent bg-accent text-background" : "border-accent/50 text-accent hover:bg-accent hover:text-background"}`}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {state === "copied" ? <path d="M2 6.5 4.8 9 10 3" /> : <path d="M6 7.5V1.2M3.6 3.4 6 1l2.4 2.4M2 6.5v3.3c0 .4.3.7.7.7h6.6c.4 0 .7-.3.7-.7V6.5" />}
          </svg>
          <span aria-live="polite">{state === "copied" ? "copied" : state === "failed" ? "copy failed" : "share"}</span>
        </button>
        {image && (
          <a href={image} download className={`${pill} border-white/15 text-foreground/60 hover:text-foreground hover:border-white/40`}>
            save image
          </a>
        )}
      </div>
    </div>
  );
}
