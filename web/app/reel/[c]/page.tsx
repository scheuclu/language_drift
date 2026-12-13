import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CARDS } from "@/lib/reel";
import { Reel } from "@/components/reel/Reel";
import { reelMetadata } from "../shared";

type Props = { params: Promise<{ c: string }> };

// One address per card, numbered from 1, so a single card can be shared.
export const dynamicParams = false;
export function generateStaticParams() {
  return CARDS.map((_, i) => ({ c: String(i + 1) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const i = Number((await params).c) - 1;
  return CARDS[i] ? reelMetadata(i) : {};
}

export default async function ReelCardPage({ params }: Props) {
  const i = Number((await params).c) - 1;
  if (!CARDS[i]) notFound();
  return <Reel start={i} />;
}
