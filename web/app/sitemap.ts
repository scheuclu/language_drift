import type { MetadataRoute } from "next";
import feed from "@/lib/feed.json";
import { YEARS } from "@/lib/years";

// Static routes plus a word page for every flip in the landing feed.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://worddrift.xyz";
  const lastModified = new Date();
  const words = [...new Set(feed.years.flatMap((y) => y.words.map((w) => w.w)))];
  return [
    { url: `${base}/`, lastModified, changeFrequency: "monthly", priority: 1 },
    { url: `${base}/findings`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/year`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    ...YEARS.map((y) => ({ url: `${base}/year/${y}`, lastModified, changeFrequency: "monthly" as const, priority: 0.8 })),
    { url: `${base}/space`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/arith`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    ...words.map((w) => ({
      url: `${base}/w/${encodeURIComponent(w)}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
