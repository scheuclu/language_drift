import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import feed from "@/lib/feed.json";
import { ROLE_INK } from "@/lib/journey";
import { KINDS, KIND_INK, LIMITS, PAGES, SOURCES, YEARS, fmt, kindOf, labelOf, pageOf, type HeadItem, type Kind } from "@/lib/years";
import { Series } from "@/components/findings/Series";
import { Headline } from "@/components/year/Headline";
import { Mix } from "@/components/year/Mix";

type Props = { params: Promise<{ year: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return PAGES.map((p) => ({ year: String(p.year) }));
}

const itemText = (it: HeadItem) => it.w ?? SOURCES[it.g!].label;
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = pageOf(Number((await params).year));
  if (!p) return {};
  const title = `${p.year} in English on the web — WordDrift`;
  const description = p.head.length
    ? `What ${p.year} did to English on the web. Gained most: ${list(p.head.map(itemText))}.`
    : `What ${p.year} did to English on the web: the words that peaked, arrived and were last seen.`;
  return { title, description, openGraph: { title, description }, twitter: { title, description } };
}

const W = ({ w, className = "" }: { w: string; className?: string }) => (
  <Link href={`/w/${encodeURIComponent(w)}`} className={`hover:text-accent transition-colors ${className}`}>
    {w}
  </Link>
);
const Dot = ({ kind, className = "mr-1.5" }: { kind: Kind; className?: string }) => (
  <span className={`inline-block w-1.5 h-1.5 rounded-full align-middle ${className}`} style={{ background: KIND_INK[kind] }} />
);

function Head({ n, name, children, lede }: { n: number; name: string; children: React.ReactNode; lede: React.ReactNode }) {
  return (
    <>
      <div className="eyebrow">
        <b>{String(n).padStart(2, "0")}</b> {name}
      </div>
      <div className="mt-8 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] gap-x-16 gap-y-5 lg:items-end">
        <h2 className="font-display text-[clamp(36px,5.4vw,84px)] leading-[0.95] tracking-[-0.015em]">{children}</h2>
        <p className="text-foreground/65 text-base sm:text-lg leading-relaxed lg:pb-2">{lede}</p>
      </div>
    </>
  );
}

// Rose / fell: one row per word, the two years' figures, and its source if it has one.
function Moves({ title, rows, empty }: { title: string; rows: { w: string; a: number; b: number; g: number }[]; empty: string }) {
  return (
    <div className="panel p-6 sm:p-8">
      <h3 className="font-display text-3xl sm:text-4xl leading-none">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-5 text-sm text-foreground/55 leading-relaxed">{empty}</p>
      ) : (
        <ul className="mt-5 divide-y divide-white/[0.06]">
          {rows.map((x) => (
            <li key={x.w} className="py-2 grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,11rem)] gap-x-4 items-baseline">
              <W w={x.w} className="font-display text-2xl leading-tight truncate" />
              <span className="font-mono text-xs sm:text-[13px] text-foreground/55 tabular-nums whitespace-nowrap">
                {fmt(x.a)} <span className="text-foreground/30">→</span> <span className="text-foreground/90">{fmt(x.b)}</span>
              </span>
              <span className="col-span-2 sm:col-span-1 font-mono text-[11px] text-foreground/45 truncate">
                {x.g >= 0 && (
                  <>
                    <Dot kind={kindOf(x.g)} />
                    {labelOf(x.g)}
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const FLIP_GROUPS: { id: string; kind: Kind; name: string; note: string }[] = [
  { id: "world", kind: "none", name: "The world", note: "An event, a product or a person took the word somewhere new." },
  { id: "prose", kind: "prose", name: "Machine prose", note: "The word was pulled into the register of software-written text." },
  { id: "spam", kind: "spam", name: "Spam", note: "Not English changing. Spam pages grew until they owned the word." },
  { id: "crawl", kind: "crawl", name: "The crawl", note: "Not English changing. A kind of page left or entered the sample, and the word’s company changed with it." },
];

export default async function YearPage({ params }: Props) {
  const year = Number((await params).year);
  const p = pageOf(year);
  if (!p) notFound();
  const i = YEARS.indexOf(year);
  const prev = PAGES[i - 1];
  const next = PAGES[i + 1];
  const first = YEARS[0];
  const flips = feed.years.find((y) => y.year === year)?.words ?? [];
  const total = p.moment.length;
  const none = p.kinds.none ?? 0;
  const moved = PAGES.filter((q) => q.moved !== null).sort((a, b) => b.moved! - a.moved!);
  const movedRank = moved.findIndex((q) => q.year === year) + 1;

  // The year's most particular words, grouped by the source each was matched to.
  const groups = new Map<number, typeof p.moment>();
  for (const m of p.moment) groups.set(m.g, [...(groups.get(m.g) ?? []), m]);
  const unlabelled = groups.get(-1) ?? [];
  const labelled = [...groups.entries()].filter(([g]) => g >= 0).sort((a, b) => b[1].length - a[1].length);

  let n = 0;
  return (
    <main className="flex-1 pt-28 sm:pt-36 pb-24">
      <section className="page">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/year" className="kicker hover:text-foreground transition-colors">
            <span className="kicker-dot" />
            yearbook · {year}
          </Link>
          <nav aria-label="Years" className="flex flex-wrap items-center gap-x-0.5 gap-y-1 font-mono text-xs tabular-nums">
            {YEARS.map((y) => (
              <Link
                key={y}
                href={`/year/${y}`}
                aria-current={y === year ? "page" : undefined}
                className={`px-2 py-1 rounded-md transition-colors ${
                  y === year ? "text-foreground bg-white/[0.08]" : "text-foreground/50 hover:text-accent hover:bg-white/[0.04]"
                }`}
              >
                <span className="sm:hidden">’{String(y).slice(2)}</span>
                <span className="hidden sm:inline">{y}</span>
              </Link>
            ))}
          </nav>
        </div>

        <div className="mt-8 font-display text-[clamp(120px,27vw,380px)] leading-[0.78] tracking-[-0.03em] text-foreground/[0.13] tabular-nums select-none" aria-hidden>
          {year}
        </div>
        <h1 className="-mt-[0.35em] relative font-display text-[clamp(40px,6.6vw,104px)] leading-[0.95] tracking-[-0.02em] max-w-6xl">
          <span className="sr-only">{year}: </span>
          <Headline items={p.head} links />
        </h1>
        <div className="mt-8 grid lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] gap-x-16 gap-y-6">
          <p className="text-foreground/65 text-base sm:text-lg leading-relaxed">
            {i === 0 ? (
              <>
                This headline is computed, not written. {year} is the first year in the data, so it names what peaked in{" "}
                {year} furthest above its own later average.
              </>
            ) : p.head.length === 0 ? (
              <>
                This headline is computed, not written. Nothing that reached {LIMITS.move_pm} uses per million words in{" "}
                {year} had at least doubled since {year - 1}.
              </>
            ) : (
              <>
                This headline is computed, not written. It names the {p.head.length === 1 ? "one thing" : `${p.head.length} things`} that
                gained most on {year - 1} among words that at least doubled.
              </>
            )}{" "}
            Plain type is a source of pages, with its words added up. Italics are single words that no known source explains.
          </p>
          <dl className="font-mono text-xs sm:text-[13px] leading-relaxed text-foreground/60 space-y-2.5 lg:pt-1">
            {p.head.length > 0 && (
              <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3">
                <dt className="uppercase tracking-[0.18em] text-[10px] text-foreground/45 pt-0.5">gained</dt>
                <dd>
                  {p.head.map((it, j) => (
                    <span key={j}>
                      {j > 0 && " · "}
                      <span className="text-foreground/90">{itemText(it)}</span> +{fmt(it.pm)}
                    </span>
                  ))}{" "}
                  per million
                </dd>
              </div>
            )}
            {p.out.length > 0 && (
              <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3">
                <dt className="uppercase tracking-[0.18em] text-[10px] text-foreground/45 pt-0.5">shrank</dt>
                <dd>
                  {p.out.map((it, j) => (
                    <span key={j}>
                      {j > 0 && " · "}
                      <span className="text-foreground/90">{itemText(it)}</span> −{fmt(it.pm)}
                    </span>
                  ))}{" "}
                  per million
                </dd>
              </div>
            )}
            {p.moved !== null && (
              <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3">
                <dt className="uppercase tracking-[0.18em] text-[10px] text-foreground/45 pt-0.5">movement</dt>
                <dd>
                  common words moved <span className="text-foreground/90">{p.moved.toFixed(3)}</span> from {year - 1} (median
                  cosine distance), rank {movedRank} of {moved.length} year-to-year steps
                </dd>
              </div>
            )}
          </dl>
        </div>
      </section>

      {/* words to chart */}
      {p.series.length > 0 && (
        <section className="page mt-20 sm:mt-28">
          <Head
            n={++n}
            name="in four words"
            lede={
              <>
                The four words with no known source that {i === 0 ? "stood" : "gained most on the year before, or stood"} furthest above their own
                average in {year}. Uses per million words; each chart has its own scale, starting at zero.
              </>
            }
          >
            {list(p.series.slice(0, 3).map((s) => s.w))}, <em className="text-gold-violet">across twelve years.</em>
          </Head>
          <div className="mt-10 grid sm:grid-cols-2 xl:grid-cols-4 gap-5">
            {p.series.map((s) => (
              <div key={s.w} className="panel p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <W w={s.w} className="font-display text-3xl leading-tight truncate" />
                  <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-foreground/45 shrink-0 tabular-nums">
                    {fmt(s.pm[i])} in {year}
                  </div>
                </div>
                <div className="mt-3">
                  <Series years={YEARS} pm={s.pm} height={140} mark={{ year, label: String(year) }} title={s.w} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* most particular words */}
      <section className="page mt-24 sm:mt-36">
        <Head
          n={++n}
          name={`particular to ${year}`}
          lede={
            <>
              The {total} words that peaked in {year} and stand furthest above their own average across the other eleven
              years. Each was matched to the source it sits closest to in the {year} embedding, if any is close enough.
            </>
          }
        >
          {none} of the {total} words most particular to {year} have <em className="text-gold-violet">no known source.</em>
        </Head>
        <div className="stage mt-10 p-5 sm:p-8 xl:p-10">
          <Mix kinds={p.kinds} height={14} />
          {unlabelled.length > 0 && (
            <div className="mt-9">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/55">
                <Dot kind="none" className="mr-2" />
                no known source
              </div>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-x-8 gap-y-5">
                {unlabelled.map((m) => (
                  <Link key={m.w} href={`/w/${encodeURIComponent(m.w)}`} className="group block min-w-0">
                    <div className="font-display text-2xl sm:text-[28px] leading-tight truncate group-hover:text-accent transition-colors">{m.w}</div>
                    <div className="mt-0.5 font-mono text-xs text-foreground/55 tabular-nums">
                      {fmt(m.pm)} per M · <span className="text-foreground/85">{m.x.toFixed(1)}×</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
          {labelled.length > 0 && (
            <div className="mt-10 grid md:grid-cols-2 gap-x-12 gap-y-6">
              {labelled.map(([g, ms]) => (
                <div key={g} className="min-w-0">
                  <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/55">
                    <Dot kind={kindOf(g)} className="mr-2" />
                    {labelOf(g)} <span className="text-foreground/35 tabular-nums">{ms.length}</span>
                  </div>
                  <div className="mt-2 font-mono text-[13px] sm:text-sm leading-relaxed text-foreground/70">
                    {ms.map((m, j) => (
                      <span key={m.w}>
                        {j > 0 && ", "}
                        <W w={m.w} /> <span className="text-foreground/35 tabular-nums">{m.x.toFixed(1)}×</span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
          The multiple is the word&apos;s frequency in {year} over its average in the other years. Words below{" "}
          {LIMITS.moment_pm} uses per million in {year} are left out. “No known source” is not a verdict: it only says
          the word is not close to the seed words of any source named here.
        </p>

        {p.sources.length > 0 && (
          <>
            <h3 className="mt-14 font-display text-3xl sm:text-4xl">The sources behind them</h3>
            <p className="mt-2 text-sm sm:text-base text-foreground/55 max-w-2xl leading-relaxed">
              Each chart adds up the hand-picked seed words of one source, in uses per million words, on its own scale
              starting at zero. The dashed line is {year}.
            </p>
            <div className="mt-6 grid sm:grid-cols-2 xl:grid-cols-4 gap-5">
              {p.sources.map((s) => (
                <div key={s.g} className="panel p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="font-display text-2xl leading-tight">
                      <Dot kind={kindOf(s.g)} className="mr-2 mb-1" />
                      {labelOf(s.g)}
                    </div>
                    <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-foreground/45 shrink-0 tabular-nums">
                      {s.n} of {total}
                    </div>
                  </div>
                  <div className="mt-3">
                    <Series years={YEARS} pm={s.pm} height={130} mark={{ year, label: "" }} labelPeak title={labelOf(s.g)} />
                  </div>
                  <div className="mt-3 font-mono text-[11px] leading-relaxed text-foreground/50">{SOURCES[s.g].seeds.join(", ")}</div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* rose and fell */}
      {i > 0 && (
        <section className="page mt-24 sm:mt-36">
          <Head
            n={++n}
            name="in and out"
            lede={
              <>
                Ranked by the ratio between {year - 1} and {year}, among words at {LIMITS.move_pm} uses per million or
                more on their higher side. Figures are uses per million words in {year - 1} and {year}.
              </>
            }
          >
            What multiplied, <em className="text-gold-violet">and what drained away.</em>
          </Head>
          <div className="mt-10 grid lg:grid-cols-2 gap-6">
            <Moves title={`Rose fastest into ${year}`} rows={p.rose} empty={`Nothing at ${LIMITS.move_pm} per million or more grew by half.`} />
            <Moves title={`Fell fastest from ${year - 1}`} rows={p.fell} empty={`Nothing at ${LIMITS.move_pm} per million or more shrank by a third.`} />
          </div>
        </section>
      )}

      {/* flips */}
      <section className="page mt-24 sm:mt-36">
        <Head
          n={++n}
          name="turned"
          lede={
            flips.length > 0 ? (
              <>
                The {flips.length} highest-scoring words whose best split into a “before” and an “after” falls at {year}, as on the
                home page. Of these, {flips.filter((f) => f.t !== "world").length} trace to spam, the crawl or machine prose.
              </>
            ) : (
              <>A flip needs two years on each side to be told from noise, so none can be dated to {year}.</>
            )
          }
        >
          {flips.length > 0 ? (
            <>
              Words that kept one company before {year} <em className="text-gold-violet">and another from then on.</em>
            </>
          ) : (
            <>
              No flips can be dated <em className="text-gold-violet">to {year}.</em>
            </>
          )}
        </Head>
        {flips.length > 0 && (
          <div className="mt-10 grid md:grid-cols-2 gap-6">
            {FLIP_GROUPS.map((g) => {
              const ws = flips.filter((f) => f.t === g.id);
              if (ws.length === 0) return null;
              const shown = ws.slice(0, g.id === "world" ? 12 : 8);
              return (
                <div key={g.id} className={`panel p-6 sm:p-8 ${g.id === "world" ? "md:row-span-3" : ""}`}>
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="font-display text-3xl sm:text-4xl leading-none">
                      <Dot kind={g.kind} className="mr-2.5 mb-1.5" />
                      {g.name}
                    </h3>
                    <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-foreground/45 tabular-nums shrink-0">
                      {ws.length} {ws.length === 1 ? "word" : "words"}
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-foreground/55 leading-relaxed">{g.note}</p>
                  <ul className="mt-5 divide-y divide-white/[0.06]">
                    {shown.map((x) => (
                      <li key={x.w} className="py-2.5 grid sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-x-4 gap-y-0.5 items-baseline">
                        <W w={x.w} className="font-display text-2xl sm:text-[28px] leading-tight truncate" />
                        <div className="font-mono text-xs sm:text-[13px] text-foreground/55 leading-relaxed min-w-0">
                          <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: ROLE_INK.left }} />
                          {x.from.slice(0, 2).join(", ")}
                          <span className="mx-1.5 text-foreground/30">→</span>
                          <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: ROLE_INK.joined }} />
                          <span className="text-foreground/85">{x.to.slice(0, 2).join(", ")}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {ws.length > shown.length && (
                    <div className="mt-4 font-mono text-[11px] text-foreground/45 leading-relaxed">
                      and {ws.slice(shown.length).map((x, j) => (
                        <span key={x.w}>
                          {j > 0 && ", "}
                          <W w={x.w} />
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {flips.length > 0 && (
          <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
            <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{ background: ROLE_INK.left }} />
            company the word kept before {year}
            <span className="inline-block w-1.5 h-1.5 rounded-full ml-4 mr-1.5 align-middle" style={{ background: ROLE_INK.joined }} />
            company it kept from {year} on. The four groups come from the home feed, which sorts a flip by the words it
            landed beside.
          </p>
        )}
      </section>

      {/* arrived and last seen */}
      {(p.arrived.length > 0 || p.gone.length > 0) && (
        <section className="page mt-24 sm:mt-36">
          <Head
            n={++n}
            name="arrived and last seen"
            lede={
              <>
                A word counts as in use at {LIMITS.present_pm} per million or more. Arrivals crossed that line in {year} and
                stayed above it. Last-seen words never came back above it after {year}.
              </>
            }
          >
            {p.arrived.length > 0 && p.gone.length > 0 ? (
              <>
                Who came in, <em className="text-gold-violet">and who left.</em>
              </>
            ) : p.arrived.length > 0 ? (
              <>
                Who <em className="text-gold-violet">came in.</em>
              </>
            ) : (
              <>
                Who <em className="text-gold-violet">left.</em>
              </>
            )}
          </Head>
          <div className="mt-10 grid lg:grid-cols-2 gap-6">
            {p.arrived.length > 0 && (
              <div className="panel p-6 sm:p-8">
                <h3 className="font-display text-3xl sm:text-4xl leading-none">Arrived in {year}</h3>
                <ul className="mt-5 divide-y divide-white/[0.06]">
                  {p.arrived.map((x) => (
                    <li key={x.w} className="py-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 items-baseline">
                      <W w={x.w} className="font-display text-2xl leading-tight truncate" />
                      <span className="font-mono text-xs text-foreground/55 tabular-nums whitespace-nowrap">{fmt(x.pm)} per M</span>
                      <span className="col-span-2 font-mono text-[11px] sm:text-xs text-foreground/50 truncate">
                        {x.g >= 0 && (
                          <span className="text-foreground/65">
                            <Dot kind={kindOf(x.g)} />
                            {labelOf(x.g)} ·{" "}
                          </span>
                        )}
                        beside {x.to.join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {p.gone.length > 0 && (
              <div className="panel p-6 sm:p-8">
                <h3 className="font-display text-3xl sm:text-4xl leading-none">Last seen in {year}</h3>
                <ul className="mt-5 divide-y divide-white/[0.06]">
                  {p.gone.map((x) => (
                    <li key={x.w} className="py-2 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 items-baseline">
                      <W w={x.w} className="font-display text-2xl leading-tight truncate" />
                      <span className="font-mono text-xs text-foreground/55 tabular-nums whitespace-nowrap">
                        peak {fmt(x.pm)} in {x.py}
                      </span>
                      {x.g >= 0 && (
                        <span className="col-span-2 font-mono text-[11px] sm:text-xs text-foreground/65 truncate">
                          <Dot kind={kindOf(x.g)} />
                          {labelOf(x.g)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <p className="mt-6 text-sm text-foreground/50 max-w-3xl leading-relaxed">
            Arrivals are the most frequent of the year&apos;s new words, with the common words nearest to them afterwards; the
            figure is uses per million in {year}. Last-seen words were in use for at least three years and are ordered by
            their peak. {year >= YEARS[YEARS.length - 2] ? `Nothing can be called last seen in ${year} yet: that needs two later years.` : ""}
            {year <= first + 1 ? ` Arrivals start in ${first + 2}: the test needs two earlier years without the word.` : ""}
          </p>
        </section>
      )}

      {/* method and neighbours */}
      <section className="page mt-24 sm:mt-36">
        <div className="hairline mb-12 sm:mb-16" />
        <div className="grid md:grid-cols-3 gap-10 md:gap-14">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">written by hand</div>
            <p className="text-foreground/70 leading-relaxed">
              The {SOURCES.length} sources and the few seed words that define each, the names of the four kinds, and the
              section titles. No sentence on this page was written for {year} in particular.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">computed</div>
            <p className="text-foreground/70 leading-relaxed">
              The headline, every list, every figure, and which source a word is matched to. A match means the word sits
              close to two of a source&apos;s seeds in that year&apos;s embedding. Some matches are wrong, and a new kind of spam
              shows up as “no known source” until someone names it.
            </p>
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent mb-4">the four kinds</div>
            <ul className="space-y-2 text-sm text-foreground/60 leading-relaxed">
              {KINDS.map((k) => (
                <li key={k.id}>
                  <Dot kind={k.id} className="mr-2" />
                  <span className="text-foreground/85">{k.name}.</span> {k.note}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-16 sm:mt-20 grid grid-cols-2 gap-6">
          <div>
            {prev && (
              <Link href={`/year/${prev.year}`} className="group block">
                <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-foreground/45">← the year before</div>
                <div className="mt-2 font-display text-6xl sm:text-8xl leading-none text-foreground/40 group-hover:text-accent transition-colors tabular-nums">
                  {prev.year}
                </div>
              </Link>
            )}
          </div>
          <div className="text-right">
            {next && (
              <Link href={`/year/${next.year}`} className="group block">
                <div className="font-mono text-[10px] uppercase tracking-[0.25em] text-foreground/45">the year after →</div>
                <div className="mt-2 font-display text-6xl sm:text-8xl leading-none text-foreground/40 group-hover:text-accent transition-colors tabular-nums">
                  {next.year}
                </div>
              </Link>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
