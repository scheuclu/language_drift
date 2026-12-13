import type { Metadata } from "next";
import { Game } from "@/components/play/Game";

const title = "Which word changed company? — WordDrift daily";
const description =
  "One word a day. See the company it keeps on the web now, the company it kept in 2014, and the year it switched. Guess it in as few clues as you can.";
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/play" },
  openGraph: { title, description, url: "/play" },
  twitter: { title, description },
};

export default function PlayPage() {
  return <Game />;
}
