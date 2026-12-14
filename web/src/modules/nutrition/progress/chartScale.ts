// Pixel mapping for the weight chart: the demo's drawChart() margins, as pure functions.

/** Margins in px: left, right (room for the kg labels), top, bottom (room for the date labels). */
export const MARGIN = { L: 4, R: 34, T: 14, B: 22 } as const

export type ChartScale = {
  /** Day index (0 = the chart's first day) -> x in px. */
  x(i: number): number
  /** Weight in kg -> y in px (heavier is higher). */
  y(kg: number): number
  /** x in px -> the nearest day index (not clamped; the caller clamps to the data). */
  indexAt(px: number): number
}

export function chartScale({
  width,
  height,
  xMax,
  yMin,
  yMax,
}: {
  width: number
  height: number
  xMax: number
  yMin: number
  yMax: number
}): ChartScale {
  const { L, R, T, B } = MARGIN
  const plotW = Math.max(1, width - L - R)
  const plotH = Math.max(1, height - T - B)
  const span = Math.max(1, xMax)
  const ySpan = yMax - yMin || 1
  return {
    x: (i) => L + (i / span) * plotW,
    y: (kg) => T + ((yMax - kg) / ySpan) * plotH,
    indexAt: (px) => Math.round(((px - L) / plotW) * span),
  }
}
