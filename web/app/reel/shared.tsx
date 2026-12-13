import type { Metadata } from "next";
import { CARDS, cardPath } from "@/lib/reel";

const description =
  "A one-minute, tap-through recap of how English changed on the web between 2014 and 2025: zoom, lockdown, donald, alexa, copilot, and the words that suddenly multiplied.";

/** Page metadata for the reel opened at card index `i`. */
export function reelMetadata(i: number): Metadata {
  const title = `${CARDS[i].share} — WordDrift`;
  return {
    title,
    description,
    alternates: { canonical: i === 0 ? "/reel" : cardPath(i) },
    openGraph: { title, description },
    twitter: { title, description },
  };
}
