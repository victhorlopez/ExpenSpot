// Reads the BODY file of Zepp Life's own data export (Profile > Settings > Account > Export data).
// Its columns, as other tools that read it know them: time, weight, height, bmi, fatRate,
// bodyWaterRate, boneMass, metabolism, muscleRate, visceralFat. 0 or "null" means not measured.
import type { WeighInFileReader } from '../../../application/ports/out';
import { AppError } from '../../../domain/appError';
import { isWeight, type BodyFigures, type WeighIn } from '../../../domain/health';

const FIGURES: readonly [keyof BodyFigures, string][] = [
  ['fatPct', 'fatRate'],
  ['waterPct', 'bodyWaterRate'],
  ['muscleKg', 'muscleRate'], // kilos, in spite of its name
  ['boneKg', 'boneMass'],
  ['visceralFat', 'visceralFat'],
  ['basalKcal', 'metabolism'],
];

/** "2026-01-31 06:30:00+0000", which not every browser reads as it is. */
const parseTime = (text: string): number =>
  Date.parse(text.trim().replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));

const round = (n: number) => Math.round(n * 100) / 100;

export const zeppCsv: WeighInFileReader = {
  read(file) {
    const [head = '', ...lines] = file.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
    const columns = head.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (!columns.includes('time') || !columns.includes('weight')) throw new AppError('weighInFile');

    const found = new Map<string, WeighIn>();
    let skipped = 0;
    for (const line of lines) {
      const cells = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const text = (name: string) => cells[columns.indexOf(name)] ?? '';
      const time = parseTime(text('time'));
      const kg = Number(text('weight'));
      // Also things put on the scale, such as a bag.
      if (Number.isNaN(time) || !isWeight(kg)) {
        skipped++;
        continue;
      }
      const figures = FIGURES.flatMap(([key, name]) => {
        const value = Number(text(name));
        return value > 0 ? [[key, round(value)]] : [];
      });
      const id = `zepp:${Math.floor(time / 1000)}`;
      found.set(id, { id, time: new Date(time).toISOString(), kg: round(kg), ...Object.fromEntries(figures) });
    }
    return { weighIns: [...found.values()], skipped };
  },
};
