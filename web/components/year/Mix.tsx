import { KINDS, type Kind } from "@/lib/years";

/** How a year's most particular words split by source kind: one stacked bar, counts in text. */
export function Mix({ kinds, height = 10, counts = true }: { kinds: Partial<Record<Kind, number>>; height?: number; counts?: boolean }) {
  const parts = KINDS.map((k) => ({ ...k, n: kinds[k.id] ?? 0 })).filter((k) => k.n > 0);
  const total = parts.reduce((s, k) => s + k.n, 0) || 1;
  const label = parts.map((k) => `${k.n} ${k.name}`).join(", ");
  return (
    <div>
      <div role="img" aria-label={`Of ${total} words: ${label}`} className="flex gap-[2px] w-full" style={{ height }}>
        {parts.map((k) => (
          <span key={k.id} title={`${k.n} of ${total}: ${k.name}`} className="rounded-full" style={{ flex: k.n, background: k.ink, opacity: 0.85 }} />
        ))}
      </div>
      {counts && (
        <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs text-foreground/60 tabular-nums">
          {parts.map((k) => (
            <span key={k.id} className="whitespace-nowrap">
              <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: k.ink }} />
              <span className="text-foreground/90">{k.n}</span> {k.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
