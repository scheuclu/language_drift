"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(QUERY);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** The OS "reduce motion" setting; false on the server, corrected after hydration. */
export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

/** True once the element has been on screen. */
export function useSeen<T extends Element>(ref: React.RefObject<T | null>, amount = 0.25) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setSeen(true), { threshold: amount });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, amount, seen]);
  return seen;
}

const SECONDS_PER_YEAR = 0.75;

/**
 * A playhead over `n` years as a fractional index. It plays once when the
 * element first comes on screen. With reduced motion it does not start by
 * itself and rests on the last year; pressing play then steps a year at a time.
 */
export function useYearPlayer(n: number, ref: React.RefObject<Element | null>) {
  const last = n - 1;
  const reduce = useReducedMotion();
  const [s, setS] = useState({ t: 0, playing: false, touched: false });
  const t = s.touched ? s.t : reduce ? last : 0;

  useEffect(() => {
    const el = ref.current;
    if (!el || reduce) return;
    const io = new IntersectionObserver(
      (e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        io.disconnect();
        setS((p) => (p.touched ? p : { t: 0, playing: true, touched: true }));
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, reduce]);

  useEffect(() => {
    if (!s.playing) return;
    if (reduce) {
      const id = window.setInterval(() => {
        setS((p) => {
          const nt = Math.min(last, Math.floor(p.t) + 1);
          return { ...p, t: nt, playing: nt < last };
        });
      }, 800);
      return () => window.clearInterval(id);
    }
    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000);
      prev = now;
      setS((p) => {
        const nt = Math.min(last, p.t + dt / SECONDS_PER_YEAR);
        return { ...p, t: nt, playing: p.playing && nt < last };
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [s.playing, reduce, last]);

  const toggle = useCallback(() => {
    setS((p) => {
      const cur = p.touched ? p.t : reduce ? last : 0;
      if (p.playing) return { ...p, playing: false };
      return { t: cur >= last ? 0 : cur, playing: true, touched: true };
    });
  }, [reduce, last]);
  const seek = useCallback((v: number) => setS({ t: Math.max(0, Math.min(last, v)), playing: false, touched: true }), [last]);

  return { t, playing: s.playing, toggle, seek, reduce };
}
