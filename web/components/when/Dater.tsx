"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import when from "@/lib/when.json";
import { analyse, ERAS, eraOf, loadModel, YEARS, type Evidence, type Model } from "@/lib/when";
import { YearBars } from "./YearBars";

// Written for this page, each in a manner the web had at some point.
const EXAMPLES: { label: string; text: string }[] = [
  {
    label: "a studio brochure",
    text: "Nestled in the heart of a bustling coastal town, our studio offers a serene escape for enthusiasts of handmade ceramics. Every piece is meticulously crafted, ensuring a seamless blend of durability and timeless elegance. Whether you are navigating your first glaze or looking to elevate an existing practice, our tailored workshops cater to your preferences and delve into the intricate artistry behind each vessel. We believe in fostering a vibrant community, embracing sustainability, and showcasing the unparalleled craftsmanship of local makers. Embark on a transformative journey with us and discover insights that will enhance your creativity.",
  },
  {
    label: "a forum post",
    text: "ok so i finally got around to fixing the old desktop tonight. it was a pain, alot of the drivers on the cd were outdated and the perl script some guy posted on his geocities page didnt work at all lol. btw does anybody know if the new ipod syncs with linux yet? i dont want to install itunes again, that thing is crap. also my myspace layout broke when i pasted the html in, the tables are all over the place. anyway i uploaded pics of the case mod to flickr, link is on my blogspot. thx for the help everybody, will post an update tho if it dies again. email me or leave a comment below.",
  },
  {
    label: "a lockdown diary",
    text: "Week six of working from home and the days have started to blur. We queue outside the supermarket two metres apart, everyone in masks, and the kids do their lessons over Zoom at the kitchen table while I sit in back to back video calls. My sister had her vaccine appointment moved twice. Since the lockdown began we have barely seen anyone, although the neighbours organised a socially distanced quiz in the street, which was lovely. I keep scrolling TikTok far too late at night, reading about the pandemic, case numbers and the furlough scheme. They say the quarantine rules may ease next month if the coronavirus figures keep falling.",
  },
  {
    label: "a walk in the woods",
    text: "The path leaves the village behind the church and climbs through beech woods for about an hour. In spring the ground is covered with wild garlic, and you can smell it long before you see it. At the top there is a wooden bench where my grandfather used to sit and eat his bread and cheese. He said the view was the same as when he was a boy, apart from the road in the valley. We walked up there again last week. It rained on the way down, and the dog would not come out from under the trees until it stopped.",
  },
];

const MAX_CHARS = 60000;
const SHOWN = 10;
const E = when.eval;
const pct = (v: number) => `${v * 100 >= 10 ? Math.round(v * 100) : (v * 100).toFixed(1)}%`;
const fmt = (v: number) => (v >= 100 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(0) : v.toFixed(v >= 1 ? 1 : 2));
const times = (r: number) => (r >= 100 ? "over 100×" : r >= 10 ? `${Math.round(r)}×` : `${r.toFixed(1)}×`);
const eraInk = (yi: number) => ERAS[eraOf(yi)].ink;
const Dot = ({ ink }: { ink: string }) => (
  <span className="inline-block w-2 h-2 rounded-full shrink-0" style={{ background: ink }} />
);

function Row({ ev }: { ev: Evidence }) {
  const [hover, setHover] = useState<number | null>(null);
  return (
    <li
      className={`py-3 grid grid-cols-[minmax(0,1fr)_5.5rem] sm:grid-cols-[minmax(0,13rem)_6.5rem_minmax(0,1fr)] gap-x-5 gap-y-1 items-center ${ev.counted ? "" : "opacity-55"}`}
    >
      <div className="min-w-0 flex items-baseline gap-2.5">
        <span className="translate-y-[-3px]">
          <Dot ink={ERAS[ev.era].ink} />
        </span>
        <Link
          href={`/w/${encodeURIComponent(ev.w)}`}
          className="font-display text-2xl sm:text-[28px] leading-tight truncate hover:text-accent transition-colors"
        >
          {ev.w}
        </Link>
      </div>
      <YearBars
        years={YEARS}
        values={ev.pm}
        ink={eraInk}
        height={26}
        format={fmt}
        onHover={setHover}
        title={`${ev.w}, uses per million words`}
      />
      <div className="col-span-2 sm:col-span-1 font-mono text-xs text-foreground/60 leading-relaxed tabular-nums min-w-0">
        {hover !== null ? (
          <>
            <span className="text-foreground/90">{YEARS[hover]}</span> · {fmt(ev.pm[hover])} per million words
          </>
        ) : (
          <>
            <span className="text-foreground/90">{times(ev.ratio)}</span> as common in {ev.best} as in {ev.worst}
            {ev.tag && (
              <span className="ml-2 whitespace-nowrap text-foreground/75">
                · {ev.tag.label}
                {!ev.counted && ", not counted"}
              </span>
            )}
          </>
        )}
      </div>
    </li>
  );
}

function Marked({ text, spans, evidence }: { text: string; spans: { start: number; end: number; ev: number }[]; evidence: Evidence[] }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  spans.forEach((s, k) => {
    if (s.start > at) out.push(text.slice(at, s.start));
    const ev = evidence[s.ev];
    out.push(
      <span
        key={k}
        className="text-foreground"
        style={{
          textDecorationLine: "underline",
          textDecorationStyle: ev.counted ? "solid" : "dotted",
          textDecorationThickness: 2,
          textUnderlineOffset: 4,
          textDecorationColor: ev.counted ? ERAS[ev.era].ink : "rgba(232,230,224,0.45)",
        }}
      >
        {text.slice(s.start, s.end)}
      </span>,
    );
    at = s.end;
  });
  out.push(text.slice(at));
  return <>{out}</>;
}

export function Dater() {
  const [text, setText] = useState(EXAMPLES[0].text);
  const [model, setModel] = useState<Model | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const deferred = useDeferredValue(text);

  useEffect(() => {
    let live = true;
    loadModel().then(
      (m) => live && setModel(m),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  const a = useMemo(() => (model ? analyse(deferred, model) : null), [deferred, model]);
  const tally = a ? ERAS.map((_, e) => a.evidence.filter((x) => x.counted && x.era === e).length) : null;
  const enough = a !== null && a.post !== null;
  const lean =
    a?.eraMass &&
    a.eraMass
      .map((mass, e) => ({ e, mass, even: (ERAS[e].to - ERAS[e].from + 1) / YEARS.length }))
      .sort((x, y) => y.mass / y.even - x.mass / x.even)[0];
  const leans = lean && lean.mass / lean.even >= 1.4;
  const reg = a?.register;
  const dense = reg && reg.rate >= when.register.minRate && reg.words.length >= when.register.minDistinct;
  const rp = when.register.pages;
  const shown = a ? (all ? a.evidence : a.evidence.slice(0, SHOWN)) : [];

  return (
    <div>
      {/* the text */}
      <div className="stage p-5 sm:p-8 xl:p-10">
        <div className="grid lg:grid-cols-2 gap-x-10 gap-y-6">
          <div className="min-w-0">
            <label htmlFor="when-text" className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/55">
              your text
            </label>
            <textarea
              id="when-text"
              value={text}
              onChange={(e) => {
                setText(e.target.value.slice(0, MAX_CHARS));
                setAll(false);
              }}
              spellCheck={false}
              placeholder="Paste a paragraph or two of English."
              className="mt-3 block w-full h-64 lg:h-80 resize-y rounded-2xl bg-white/[0.03] border border-white/10 focus:border-accent/60 focus:outline-none p-4 text-[15px] leading-relaxed text-foreground/90 placeholder:text-foreground/35"
            />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] text-foreground/50 mr-1">or try</span>
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => {
                    setText(ex.text);
                    setAll(false);
                  }}
                  className={`px-3 py-1.5 rounded-full border font-mono text-xs transition-colors ${
                    text === ex.text
                      ? "border-accent/50 text-foreground bg-accent/10"
                      : "border-white/10 text-foreground/65 hover:text-foreground hover:border-white/25"
                  }`}
                >
                  {ex.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setText("")}
                className="px-3 py-1.5 rounded-full font-mono text-xs text-foreground/50 hover:text-foreground transition-colors"
              >
                clear
              </button>
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/55">
                the words that carry a date
              </div>
              <div className="font-mono text-[11px] text-foreground/50 tabular-nums" data-testid="count">
                {a ? `${a.tokens.toLocaleString("en-US")} words, ${a.known.toLocaleString("en-US")} known` : ""}
              </div>
            </div>
            <div
              data-testid="marked"
              className="mt-3 h-64 lg:h-80 overflow-y-auto rounded-2xl border border-white/[0.06] p-4 text-[15px] leading-relaxed text-foreground/55 whitespace-pre-wrap break-words"
            >
              {failed ? (
                "The word counts could not be loaded. Reload the page to try again."
              ) : !a ? (
                "Loading twelve years of word counts (3 MB)…"
              ) : text !== deferred ? (
                deferred
              ) : a.tokens === 0 ? (
                "Underlined here: every word at least twice as common in one period as in another."
              ) : (
                <Marked text={deferred} spans={a.spans} evidence={a.evidence} />
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-xs text-foreground/65 tabular-nums">
              {ERAS.map((era, e) => (
                <span key={era.label} className="inline-flex items-center gap-2">
                  <Dot ink={era.ink} />
                  most used {era.label}
                  {tally && <span className="text-foreground">{tally[e]}</span>}
                </span>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-6 text-sm text-foreground/50 leading-relaxed max-w-3xl">
          Nothing you type is sent anywhere. The page downloads the word counts once and does the arithmetic here.
        </p>
      </div>

      {a && a.tokens > 0 && (
        <div className="mt-8 grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-6 items-start">
          {/* the words */}
          <div className="panel p-6 sm:p-8 min-w-0">
            <h2 className="font-display text-3xl sm:text-4xl leading-none">The evidence, word by word</h2>
            <p className="mt-3 text-sm text-foreground/55 leading-relaxed max-w-xl">
              Each bar is one year, 2014 to 2025, from zero: how often the word appeared per million words of the
              crawl. Listed strongest first.
            </p>
            {a.evidence.length === 0 ? (
              <p className="mt-6 text-foreground/75 leading-relaxed" data-testid="none">
                No word in this text was twice as common in one period as in another. As far as its vocabulary goes,
                it could have been written in any of the twelve years.
              </p>
            ) : (
              <>
                <ul className="mt-4 divide-y divide-white/[0.06]" data-testid="evidence">
                  {shown.map((ev) => (
                    <Row key={ev.w} ev={ev} />
                  ))}
                </ul>
                {a.evidence.length > SHOWN && (
                  <button
                    type="button"
                    onClick={() => setAll(!all)}
                    className="mt-4 font-mono text-xs text-foreground/65 hover:text-foreground underline underline-offset-4 decoration-white/25"
                  >
                    {all ? "show fewer" : `show all ${a.evidence.length}`}
                  </button>
                )}
              </>
            )}
            {a.evidence.some((x) => !x.counted) && (
              <p className="mt-5 text-sm text-foreground/50 leading-relaxed max-w-xl">
                Dotted and dimmed words are names, or belong to a kind of page that came and went in the crawl. They
                date a subject, not a piece of writing, so the year fit ignores them.
              </p>
            )}
          </div>

          <div className="grid gap-6 min-w-0">
            {/* floor */}
            <div className="panel p-6 sm:p-8">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/55">earliest it could be</div>
              {a.floor ? (
                <>
                  <div className="mt-3 font-display text-5xl sm:text-6xl leading-none" data-testid="floor">
                    {a.floor.year} <span className="text-foreground/45 text-3xl sm:text-4xl">or later</span>
                  </div>
                  <p className="mt-4 text-sm text-foreground/65 leading-relaxed">
                    <span className="text-foreground">{a.floor.words.join(", ")}</span>{" "}
                    {a.floor.words.length > 1 ? "are" : "is"} absent from the crawl before {a.floor.year}. This is the
                    one firm kind of evidence here: of {E.arrivalPages} test pages with such a word, {E.arrivalWrong}{" "}
                    {E.arrivalWrong === 1 ? "was" : "were"} older than the word.
                  </p>
                </>
              ) : (
                <>
                  <div className="mt-3 font-display text-4xl sm:text-5xl leading-none text-foreground/70" data-testid="floor">
                    No floor
                  </div>
                  <p className="mt-4 text-sm text-foreground/60 leading-relaxed">
                    None of the {Object.keys(when.arrival).length} words that first appear after 2014 is in this text.
                    That is the usual case: {pct(1 - E.arrivalShare)} of test pages have none.
                  </p>
                </>
              )}
            </div>

            {/* register */}
            <div className="panel p-6 sm:p-8">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/55">
                the post-2022 register
              </div>
              <div className="mt-3 font-display text-5xl sm:text-6xl leading-none" data-testid="register">
                {reg!.words.length}{" "}
                <span className="text-foreground/45 text-3xl sm:text-4xl">of {when.machine.length} words</span>
              </div>
              <p className="mt-4 text-sm text-foreground/65 leading-relaxed">
                {reg!.words.length === 0 ? (
                  <>
                    None of the <Link href="/findings" className="underline underline-offset-4 decoration-white/25 hover:text-foreground">{when.machine.length} words that multiplied after 2022</Link>{" "}
                    is here. Most pages have none, in every year: {pct(rp[0].none)} of those crawled {rp[0].label} and{" "}
                    {pct(rp[3].none)} of those crawled {rp[3].label}.
                  </>
                ) : (
                  <>
                    <span className="text-foreground">{reg!.words.join(", ")}</span>. That is{" "}
                    {Math.round(reg!.rate)} uses per 1,000 words.{" "}
                    {dense ? (
                      <>
                        Pages this dense in them were {pct(rp[0].share)} of those crawled {rp[0].label} and{" "}
                        {pct(rp[3].share)} of those crawled {rp[3].label}.
                      </>
                    ) : (
                      <>
                        Too few to mean anything: a page counts as dense from {when.register.minDistinct} different
                        words and {when.register.minRate} uses per 1,000.
                      </>
                    )}
                  </>
                )}
              </p>
              <div className="mt-5">
                <YearBars
                  years={YEARS}
                  values={when.register.web}
                  ink={eraInk}
                  height={72}
                  format={(v) => `${v.toFixed(2)} per 1,000 words`}
                  idle="the whole web, uses per 1,000 words"
                  title="The register across the crawl, uses per 1,000 words"
                />
              </div>
              <p className="mt-4 text-sm text-foreground/60 leading-relaxed">
                <span className="text-foreground/90">This is not an AI detector.</span> People wrote every one of
                these words before 2022 and still do. The count says the vocabulary is one the web moved towards, not
                who or what chose it.
              </p>
            </div>
          </div>

          {/* year fit */}
          <div className="panel p-6 sm:p-8 lg:col-span-2 min-w-0">
            <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-12 gap-y-6 lg:items-end">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-foreground/55">
                  and the year itself?
                </div>
                <div className="mt-3 font-display text-4xl sm:text-5xl leading-none" data-testid="lean">
                  {!enough ? "Too short to say" : leans ? `Leans ${ERAS[lean!.e].label}` : "No clear lean"}
                </div>
                <p className="mt-4 text-sm text-foreground/65 leading-relaxed">
                  {!enough ? (
                    <>The fit needs at least {when.minWords} known words.</>
                  ) : (
                    <>
                      {ERAS[lean!.e].label} gets {pct(lean!.mass)} of the weight; even odds would give it{" "}
                      {pct(lean!.even)}.{" "}
                    </>
                  )}{" "}
                  Do not read a year off this chart. On {E.test.toLocaleString("en-US")} real pages the tallest bar was
                  the right year {pct(E.exact)} of the time, where guessing gets {pct(E.chanceExact)}. The bars are
                  flattened to match that record.
                </p>
              </div>
              {enough && (
                <YearBars
                  years={YEARS}
                  values={a.post!}
                  ink={eraInk}
                  height={150}
                  format={(v) => `${pct(v)} of the weight`}
                  rule={{ value: 1 / YEARS.length, label: "even odds" }}
                  idle="how well each year's web fits this vocabulary"
                  title="Weight given to each year"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
