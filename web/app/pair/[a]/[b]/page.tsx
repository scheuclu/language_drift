import type { Metadata } from "next";
import { PairView } from "@/components/pairs/PairView";

type Props = { params: Promise<{ a: string; b: string }> };

const words = async (params: Props["params"]) => {
  const { a, b } = await params;
  return [decodeURIComponent(a).toLowerCase(), decodeURIComponent(b).toLowerCase()];
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [a, b] = await words(params);
  const title = `“${a}” and “${b}”, 2014–2025 — WordDrift`;
  const description = `How alike “${a}” and “${b}” were in each year of twelve years of English on the web, how often each was used, and the words each kept company with.`;
  return { title, description, openGraph: { title, description }, twitter: { title, description } };
}

export default async function PairPage({ params }: Props) {
  const [a, b] = await words(params);
  return <PairView a={a} b={b} />;
}
