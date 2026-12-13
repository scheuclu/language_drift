import type { Metadata } from "next";
import { NamesView } from "@/components/names/NamesView";

const title = "Is your name still a name? — WordDrift";
const description =
  "In 2014 “alexa” sat beside nicole, jessica and lauren. By 2017 it sat beside siri and bluetooth. Type a first name and see whether the web still treats it as one.";
export const metadata: Metadata = { title, description, openGraph: { title, description }, twitter: { title, description } };

export default function NamesPage() {
  return <NamesView />;
}
