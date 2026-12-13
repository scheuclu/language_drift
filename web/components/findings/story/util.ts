export const GOLD = "#f4b860";
export const PINK = "#e25a8c";
export const BLUE = "#3d9ee0";
export const GREY = "#7d7f8a";

/** Uses per million, to a sensible number of digits. */
export const fmt = (v: number) =>
  v >= 100 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(0) : v.toFixed(1);

/** Value of a yearly series at a fractional year index. */
export function at(a: number[], t: number) {
  const i = Math.max(0, Math.min(a.length - 1, Math.floor(t)));
  const j = Math.min(a.length - 1, i + 1);
  return a[i] + (a[j] - a[i]) * Math.max(0, Math.min(1, t - i));
}
