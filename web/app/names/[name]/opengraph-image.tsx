import { cardSummary, clean, lookup } from "@/lib/names";
import { genericCard, wordCard, OG_SIZE } from "@/lib/og";

export const alt = "Whether a first name is still a name on the web, year by year from 2014 to 2025";
export const size = OG_SIZE;
export const contentType = "image/png";

// The card for one name, from the committed names.json: no network needed.
export default async function Image({ params }: { params: Promise<{ name: string }> }) {
  let name = (await params).name;
  try {
    name = decodeURIComponent(name);
  } catch {}
  const e = lookup(name);
  return e ? wordCard(cardSummary(e)) : genericCard(clean(name) || null);
}
