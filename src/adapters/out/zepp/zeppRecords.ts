import { isWeight, type BodyFigures, type WeighIn } from '../../../domain/health';

/** Zepp's names, the same in its export and its API. */
const FIGURES: readonly [keyof BodyFigures, string][] = [
  ['fatPct', 'fatRate'],
  ['waterPct', 'bodyWaterRate'],
  ['muscleKg', 'muscleRate'], // kilos, in spite of its name
  ['boneKg', 'boneMass'],
  ['visceralFat', 'visceralFat'],
  ['basalKcal', 'metabolism'],
];

const round = (n: number) => Math.round(n * 100) / 100;

/** Undefined when it is no person's weight, such as a bag put on the scale. 0 or "null" means not measured. */
export const zeppWeighIn = (time: number, figure: (name: string) => unknown): WeighIn | undefined => {
  const kg = Number(figure('weight'));
  if (!Number.isFinite(time) || !isWeight(kg)) return undefined;
  const figures = FIGURES.flatMap(([key, name]) => {
    const value = Number(figure(name));
    return value > 0 ? [[key, round(value)]] : [];
  });
  return { id: `zepp:${Math.floor(time / 1000)}`, time: new Date(time).toISOString(), kg: round(kg), ...Object.fromEntries(figures) };
};
