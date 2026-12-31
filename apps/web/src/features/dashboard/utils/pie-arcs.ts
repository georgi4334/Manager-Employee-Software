/** The shapes of a pie or donut, for `PieChart` (docs/adr/0045-dashboard-charts.md). Pure. */

export interface PieArc {
  /** Position of the value in the input (so slices keep their entity's slot). */
  index: number;
  /** Degrees clockwise from 12 o'clock. */
  start: number;
  end: number;
  /** SVG path on a 100 × 100 view box centred at 50,50 with radius 50 (a ring segment when there is a hole). */
  path: string;
}

const point = (degrees: number, r = 50) => {
  const rad = ((degrees - 90) * Math.PI) / 180;
  return `${(50 + r * Math.cos(rad)).toFixed(3)} ${(50 + r * Math.sin(rad)).toFixed(3)}`;
};

/** The full ring (or disc without a hole); drawn with `fill-rule="evenodd"` so the hole stays open. */
export function ringPath(hole = 0): string {
  const disc = 'M 50 0 A 50 50 0 1 1 50 100 A 50 50 0 1 1 50 0 Z';
  const r = Math.round(50 * clampHole(hole) * 1000) / 1000;
  return r > 0
    ? `${disc} M 50 ${50 - r} A ${r} ${r} 0 1 0 50 ${50 + r} A ${r} ${r} 0 1 0 50 ${50 - r} Z`
    : disc;
}

const clampHole = (hole: number) => (Number.isFinite(hole) ? Math.min(0.7, Math.max(0, hole)) : 0);

/**
 * Slices of one whole, clockwise from 12 o'clock in the given order (docs/adr/0045: a pie or donut only for at most
 * 3 parts). `hole` (0–0.7 of the radius) makes ring segments. Zero and negative values get no slice; a single slice is
 * the full circle (ring); the angles add up to 360.
 */
export function pieArcs(values: readonly number[], hole = 0): PieArc[] {
  const total = values.reduce((sum, v) => sum + Math.max(0, v), 0);
  if (total <= 0) return [];
  const shown = values.flatMap((value, index) => (value > 0 ? [{ value, index }] : []));
  if (shown.length === 1) {
    return [{ index: shown[0]!.index, start: 0, end: 360, path: ringPath(hole) }];
  }
  const inner = Math.round(50 * clampHole(hole) * 1000) / 1000;
  let at = 0;
  return shown.map(({ value, index }, i) => {
    const start = at;
    const end = i === shown.length - 1 ? 360 : at + (value / total) * 360;
    at = end;
    const large = end - start > 180 ? 1 : 0;
    const path =
      inner > 0
        ? `M ${point(start)} A 50 50 0 ${large} 1 ${point(end)} L ${point(end, inner)} A ${inner} ${inner} 0 ${large} 0 ${point(start, inner)} Z`
        : `M 50 50 L ${point(start)} A 50 50 0 ${large} 1 ${point(end)} Z`;
    return { index, start, end, path };
  });
}
