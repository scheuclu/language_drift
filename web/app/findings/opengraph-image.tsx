import insights from "@/lib/insights.json";
import { findingsCard, OG_SIZE } from "@/lib/og";

export const alt = "91 words that multiplied on the web after 2022";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  const m = insights.machine;
  const years = insights.years;
  const pick = ["delve", ...m.words.map((w) => w.w).filter((w) => w !== "delve")].slice(0, 3);
  return findingsCard({
    words: m.n,
    times: m.sum[years.length - 1] / m.sum[years.indexOf(m.base)],
    since: m.base,
    last: years[years.length - 1],
    sum: m.sum,
    years,
    examples: pick,
    tag: "FINDINGS · 2014–2025",
  });
}
