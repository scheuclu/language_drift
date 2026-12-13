import type { Metadata } from "next";
import { NamesView } from "@/components/names/NamesView";
import { clean, lookup, verdict } from "@/lib/names";

type Props = { params: Promise<{ name: string }> };

function read(raw: string): string {
  try {
    return clean(decodeURIComponent(raw));
  } catch {
    return clean(raw);
  }
}

// The title states the verdict, so a shared link says it before it is opened.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const name = read((await params).name);
  const e = lookup(name);
  const title = e ? `${verdict(e).title} — WordDrift` : `Is “${name}” still a name? — WordDrift`;
  const description = e
    ? `${verdict(e).line} Measured from the company the word keeps on the web, 2014–2025. What about your name?`
    : "Type a first name and see whether the web still treats it as one, 2014–2025.";
  return { title, description, openGraph: { title, description }, twitter: { title, description } };
}

export default async function NamePage({ params }: Props) {
  return <NamesView initial={read((await params).name)} />;
}
