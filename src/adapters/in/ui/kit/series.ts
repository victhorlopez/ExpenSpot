/** A colour from the chart palette, by position. The actual colours are in theme.css. */
export type SeriesColor = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 'other';

export const SERIES_COUNT = 8;

/** The nth chart colour (from 0); neutral grey once the palette runs out. */
export const seriesColor = (index: number): SeriesColor =>
  index >= 0 && index < SERIES_COUNT ? ((index + 1) as SeriesColor) : 'other';

/** Kit-internal: the CSS value of a series colour. */
export const seriesCss = (color: SeriesColor) => `var(--ui-series-${color})`;
