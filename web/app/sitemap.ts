import type { MetadataRoute } from "next";
import feed from "@/lib/feed.json";
import names from "@/lib/names.json";

// Static routes plus a word page for every flip in the landing feed.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://worddrift.xyz";
  const lastModified = new Date();
  const words = [...new Set(feed.years.flatMap((y) => y.words.map((w) => w.w)))];
  return [
    { url: `${base}/`, lastModified, changeFrequency: "monthly", priority: 1 },
    { url: `${base}/findings`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/space`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/arith`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/names`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    ...names.gallery.flatMap((g) => g.words).map((w) => ({
      url: `${base}/names/${w}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...words.map((w) => ({
      url: `${base}/w/${encodeURIComponent(w)}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ];
}
