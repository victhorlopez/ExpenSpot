// Health: weigh-ins, typed or from a scale, and what they say together. Pure.
import { SharedError } from '../../shared/domain/appError';
import type { DietSettings } from './diet';
import { FitError } from './fitError';

/** What a body composition scale works out next to the weight. */
export interface BodyFigures {
  readonly fatPct?: number;
  readonly waterPct?: number;
  readonly muscleKg?: number;
  readonly boneKg?: number;
  /** The scale's own rating, from 1 up. */
  readonly visceralFat?: number;
  /** Basal metabolism, kcal a day. */
  readonly basalKcal?: number;
}

/** One row in the Weights tab. */
export interface WeighIn extends BodyFigures {
  /** From Zepp Life: "zepp:" and its time, so importing again finds the same one. */
  readonly id: string;
  /** ISO, UTC. */
  readonly time: string;
  readonly kg: number;
}

export interface HealthProfile {
  readonly id: string;
  readonly heightCm?: number;
  readonly goalKg?: number;
  /** Weigh-ins from Zepp Life that were deleted here, so that they do not come back. */
  readonly removedIds?: readonly string[];
  readonly diet?: DietSettings;
}

export const METRICS = ['kg', 'bmi', 'fatPct', 'muscleKg', 'waterPct', 'visceralFat', 'boneKg', 'basalKcal'] as const;
export type Metric = (typeof METRICS)[number];

export const RANGES = { month: 30, quarter: 91, year: 365, all: Infinity } as const;
export type Range = keyof typeof RANGES;

const DAY = 86_400_000;
const at = (w: WeighIn) => Date.parse(w.time);

export const isWeight = (kg: number): boolean => kg >= 20 && kg <= 300;

export const checkWeighIn = (w: WeighIn): void => {
  if (!isWeight(w.kg)) throw new FitError('weightInvalid');
  if (Number.isNaN(at(w))) throw new SharedError('dateInvalid', { date: w.time });
  if (w.fatPct !== undefined && !(w.fatPct > 0 && w.fatPct < 80)) throw new FitError('bodyFatInvalid');
};

export const checkProfile = (p: HealthProfile): void => {
  if (p.heightCm !== undefined && !(p.heightCm >= 80 && p.heightCm <= 250)) throw new FitError('heightInvalid');
  if (p.goalKg !== undefined && !isWeight(p.goalKg)) throw new FitError('weightInvalid');
};

export const metricOf = (w: WeighIn, metric: Metric, heightCm?: number): number | undefined =>
  metric === 'bmi' ? (heightCm ? w.kg / (heightCm / 100) ** 2 : undefined) : w[metric];

export interface MetricProgress {
  readonly points: readonly { readonly time: number; readonly value: number }[];
  readonly latest: number;
  /** Compared with the first one in the range; undefined when there is only one. */
  readonly change?: number;
  readonly min: number;
  readonly max: number;
  readonly average: number;
}

/** Oldest first. */
export const byTime = (list: readonly WeighIn[]): WeighIn[] => [...list].sort((a, b) => at(a) - at(b));

/** How one figure went over a range that ends now; undefined without any in it. */
export const progress = (
  weighIns: readonly WeighIn[],
  metric: Metric,
  range: Range,
  now: Date,
  heightCm?: number,
): MetricProgress | undefined => {
  const from = now.getTime() - RANGES[range] * DAY;
  const points = byTime(weighIns).flatMap((w) => {
    const value = metricOf(w, metric, heightCm);
    return value === undefined || at(w) < from ? [] : [{ time: at(w), value }];
  });
  if (!points.length) return undefined;
  const values = points.map((p) => p.value);
  const latest = values[values.length - 1];
  return {
    points,
    latest,
    change: points.length > 1 ? latest - values[0] : undefined,
    min: values.reduce((a, b) => Math.min(a, b)),
    max: values.reduce((a, b) => Math.max(a, b)),
    average: values.reduce((a, b) => a + b, 0) / values.length,
  };
};

/** Kilos a week over the last four weeks: the slope of the line that fits best, as single days go up and down. */
export const weeklyPace = (weighIns: readonly WeighIn[], now: Date): number | undefined => {
  const recent = weighIns.filter((w) => at(w) >= now.getTime() - 28 * DAY);
  if (recent.length < 3) return undefined;
  const days = recent.map((w) => at(w) / DAY);
  // Fewer days than this say more about water than about weight.
  if (Math.max(...days) - Math.min(...days) < 7) return undefined;
  const meanDay = days.reduce((a, b) => a + b, 0) / days.length;
  const meanKg = recent.reduce((s, w) => s + w.kg, 0) / recent.length;
  const slope =
    recent.reduce((s, w, i) => s + (days[i] - meanDay) * (w.kg - meanKg), 0) / days.reduce((s, d) => s + (d - meanDay) ** 2, 0);
  return slope * 7;
};

/** When the goal is reached at this pace; undefined when moving away from it, or too far off to say. */
export const goalDate = (kg: number, goalKg: number, pace: number, now: Date): Date | undefined => {
  const weeks = (goalKg - kg) / pace;
  return weeks > 0 && weeks <= 104 ? new Date(now.getTime() + weeks * 7 * DAY) : undefined;
};
