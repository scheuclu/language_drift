import Link from "next/link";
import { SOURCES, type HeadItem } from "@/lib/years";

/**
 * A year's headline, assembled from computed items. Sources are set in plain
 * type, single words in italics. With `links`, the words link to their pages.
 */
export function Headline({ items, links = false, empty = "Nothing doubled." }: { items: HeadItem[]; links?: boolean; empty?: string }) {
  if (items.length === 0) return <>{empty}</>;
  return (
    <>
      {items.map((it, i) => {
        const last = i === items.length - 1;
        const sep = i === 0 ? "" : last ? " and " : ", ";
        let text = it.w ?? SOURCES[it.g!].label;
        if (i === 0 && !it.w) text = text[0].toUpperCase() + text.slice(1);
        return (
          <span key={i}>
            {sep}
            {it.w ? (
              <em className="text-gold-violet">
                {links ? <Link href={`/w/${encodeURIComponent(it.w)}`}>{text}</Link> : text}
                {last && "."}
              </em>
            ) : (
              <>
                {text}
                {last && "."}
              </>
            )}
          </span>
        );
      })}
    </>
  );
}
