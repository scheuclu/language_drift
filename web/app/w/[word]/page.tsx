import type { Metadata } from "next";
import { JourneyView } from "@/components/journey/JourneyView";

type Props = { params: Promise<{ word: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const word = decodeURIComponent((await params).word).toLowerCase();
  const title = `“${word}”, 2014–2025 — WordDrift`;
  const description = `Follow “${word}” through twelve years of English on the web: the words it left, the words it joined, and the year it changed.`;
  return { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image", title, description } };
}

export default async function WordPage({ params }: Props) {
  const word = decodeURIComponent((await params).word).toLowerCase();
  return <JourneyView word={word} />;
}
