import { buildJourney } from "@/lib/journey";
import { inVocabulary } from "@/lib/vectors";
import { summarize, summarizeFromFeed } from "@/lib/card";
import { genericCard, wordCard, OG_SIZE } from "@/lib/og";

export const alt = "A word's twelve years on the web: when it changed, the company it left and the company it joined";
export const size = OG_SIZE;
export const contentType = "image/png";

// The card for one word. The journey is the same computation the page runs in
// the browser (lib/journey.ts): it only needs fetch, so it runs here unchanged
// and covers the whole vocabulary. If the data store does not answer, the
// committed feed still knows the sharpest flips; anything else gets the
// generic card rather than an error.
export default async function Image({ params }: { params: Promise<{ word: string }> }) {
  let word = (await params).word;
  try {
    word = decodeURIComponent(word);
  } catch {}
  word = word.toLowerCase().trim();
  const printable = word.length > 0 && word.length <= 32 && !/[\s<>\u0000-\u001f]/.test(word);
  if (!printable) return genericCard(null);

  const journey = await buildJourney(word).catch(() => null);
  const summary = journey ? summarize(journey) : summarizeFromFeed(word);
  if (summary) return wordCard(summary);
  const known = await inVocabulary(word).catch(() => null);
  return genericCard(word, known === false);
}
