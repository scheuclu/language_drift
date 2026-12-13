// The cards of /reel, in order. Which words appear, their order and the
// headlines are written by hand. Every year, number and neighbour shown on a
// card is read from reel.json (scripts/precompute_reel.py) or insights.json.

export type Head = [plain: string, accent: string];

export type Card =
  | { kind: "title"; ms: number; share: string }
  | { kind: "flip"; ms: number; share: string; word: string; head: Head; doubled?: boolean }
  | { kind: "spike"; ms: number; share: string; word: string; head: Head }
  | { kind: "trio"; ms: number; share: string; words: [string, string, string]; head: Head }
  | { kind: "count"; ms: number; share: string; word: string; head: Head }
  | { kind: "number"; ms: number; share: string }
  | { kind: "still"; ms: number; share: string; word: string; head: Head }
  | { kind: "end"; ms: 0; share: string };

const FLIP = 5200;

export const CARDS: Card[] = [
  { kind: "title", ms: 3600, share: "Twelve years of English in sixty seconds" },
  { kind: "flip", ms: FLIP, word: "zoom", head: ["zoom left the camera", "for the meeting."], share: "zoom left the camera for the meeting" },
  { kind: "spike", ms: 6000, word: "lockdown", head: ["lockdown was", "a police word."], share: "lockdown was a police word" },
  { kind: "flip", ms: FLIP, word: "donald", head: ["donald stopped being", "a first name."], share: "donald stopped being a first name" },
  { kind: "flip", ms: FLIP, word: "alexa", head: ["alexa was a girl.", "Now it is a gadget."], share: "alexa was a girl. Now it is a gadget" },
  { kind: "trio", ms: 6500, words: ["telegram", "discord", "slack"], head: ["Chat apps took", "three old words."], share: "Chat apps took three old words" },
  { kind: "trio", ms: 6500, words: ["wallet", "ripple", "tether"], head: ["Crypto took", "three more."], share: "Crypto took wallet, ripple and tether" },
  { kind: "flip", ms: FLIP, word: "copilot", head: ["copilot left", "the cockpit."], share: "copilot left the cockpit" },
  { kind: "flip", ms: FLIP, word: "testament", head: ["testament left", "the Bible."], share: "testament left the Bible", doubled: true },
  { kind: "count", ms: 5500, word: "delve", head: ["Same meaning.", "Suddenly everywhere."], share: "delve: same meaning, suddenly everywhere" },
  { kind: "number", ms: 5500, share: "The words that multiplied after 2022" },
  { kind: "still", ms: 5500, word: "karen", head: ["karen", "did not move."], share: "karen did not move" },
  { kind: "end", ms: 0, share: "Twelve years of English in sixty seconds" },
];

/** The word a card is about, for its "see this word" link. */
export function cardWord(c: Card): string | null {
  return "word" in c ? c.word : null;
}

/** A card's address. Cards are numbered from 1. */
export const cardPath = (i: number) => `/reel/${i + 1}`;
