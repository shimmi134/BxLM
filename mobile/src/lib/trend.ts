/**
 * Geometry of the small line charts of a factor's effect over time (Historial and the PDF): one point per day. The
 * vertical scale fits the line's own range (so small changes are visible), on round ticks that are labelled. No React
 * Native imports, so the PDF builder can use it too.
 */

/** Tick steps tried, in points; the first that gives at most 4 ticks is used. */
const STEPS = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2];

export type TrendGeometry = {
  /** SVG path of the line. */
  path: string;
  /** Labelled guide lines: value (points) and its y. */
  ticks: { value: number; y: number }[];
  /** Decimals to print the tick labels with. */
  decimals: number;
  /** Last point (today), for the end dot. */
  end: { x: number; y: number };
  /** y of any value on this scale (e.g. the period average). */
  yOf: (value: number) => number;
};

/** Line through `values` (one per day, oldest first) inside the box (x, y, width, height). */
export function trendGeometry(values: number[], x: number, y: number, width: number, height: number): TrendGeometry {
  const n = values.length;
  const vMin = n ? Math.min(...values) : 0;
  const vMax = n ? Math.max(...values) : 0;
  const step = STEPS.find((s) => Math.ceil(vMax / s - 1e-9) - Math.floor(vMin / s + 1e-9) <= 3) ?? STEPS[STEPS.length - 1];
  const lo = Math.floor(vMin / step + 1e-9) * step;
  let hi = Math.ceil(vMax / step - 1e-9) * step;
  if (hi - lo < step) hi = lo + step; // flat line: one step of room
  const ticks: { value: number; y: number }[] = [];
  const yOf = (v: number) => y + height - ((v - lo) / (hi - lo)) * height;
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push({ value: Math.round(v * 100) / 100, y: yOf(v) });
  const xOf = (i: number) => x + (n <= 1 ? width : (i / (n - 1)) * width);
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${xOf(i).toFixed(1)} ${yOf(v).toFixed(1)}`).join(' ');
  return {
    path,
    ticks,
    decimals: step < 0.1 ? 2 : step < 1 ? 1 : 0,
    end: { x: xOf(n - 1), y: yOf(values[n - 1] ?? 0) },
    yOf,
  };
}
