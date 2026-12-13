"use client";

type Props = {
  years: number[];
  /** Fractional year index. */
  t: number;
  playing: boolean;
  toggle: () => void;
  seek: (t: number) => void;
  /** A year to pick out on the tick row. */
  markYear?: number;
  /** Shown to the right of the slider. */
  children?: React.ReactNode;
  label: string;
};

/** Play / pause / replay and a year slider. Works with touch and keyboard. */
export function YearBar({ years, t, playing, toggle, seek, markYear, children, label }: Props) {
  const last = years.length - 1;
  const near = Math.round(t);
  const transport = playing ? "pause" : t >= last ? "replay" : "play";
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 sm:gap-5">
      <button type="button" onClick={toggle} aria-label={`${transport}: ${label}`} title={transport} className="btn-transport">
        {transport === "pause" ? (
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
            <rect x="2" y="1" width="3.5" height="12" rx="1" />
            <rect x="8.5" y="1" width="3.5" height="12" rx="1" />
          </svg>
        ) : transport === "play" ? (
          <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
            <path d="M3 1.2v11.6a.6.6 0 0 0 .9.5l9-5.8a.6.6 0 0 0 0-1L3.9.7a.6.6 0 0 0-.9.5Z" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M2.5 8a5.5 5.5 0 1 0 1.8-4.1" />
            <path d="M2.5 2v3h3" />
          </svg>
        )}
      </button>
      <div className="min-w-0">
        <input
          type="range"
          min={0}
          max={last}
          step={0.05}
          value={t}
          aria-label={`Year: ${label}`}
          aria-valuetext={String(years[near])}
          onChange={(e) => seek(parseFloat(e.target.value))}
          onKeyDown={(e) => {
            const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
            if (!d) return;
            e.preventDefault();
            seek(Math.round(t) + d);
          }}
          className="w-full block year-slider"
        />
        {/* pointer shortcut only; the slider above is the keyboard control */}
        <div className="year-ticks mt-2 font-mono text-[10px] sm:text-[11px] tabular-nums" aria-hidden>
          {years.map((yr, i) => (
            <span key={yr} onClick={() => seek(i)} className={i === near ? "text-foreground" : "text-foreground/45 hover:text-foreground/80"}>
              <i className="block w-px h-1.5" style={{ background: yr === markYear ? "#f4b860" : "currentColor" }} />
              <span className={i % 2 === 1 && i !== last ? "hidden md:inline" : i === last - 1 ? "hidden md:inline" : ""}>
                <span className="md:hidden">’{String(yr).slice(2)}</span>
                <span className="hidden md:inline">{yr}</span>
              </span>
            </span>
          ))}
        </div>
      </div>
      {children}
    </div>
  );
}
