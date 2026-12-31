// Reads the BODY file of Zepp Life's own data export (Profile > Settings > Account > Export data).
// Its columns, as other tools that read it know them: time, weight, height, bmi, fatRate,
// bodyWaterRate, boneMass, metabolism, muscleRate, visceralFat. 0 or "null" means not measured.
import type { WeighInFileReader } from '../../../application/ports/out';
import { AppError } from '../../../domain/appError';
import type { WeighIn } from '../../../domain/health';
import { zeppWeighIn } from './zeppRecords';

/** "2026-01-31 06:30:00+0000", which not every browser reads as it is. */
const parseTime = (text: string): number =>
  Date.parse(text.trim().replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));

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
      const weighIn = zeppWeighIn(time, text);
      if (weighIn) found.set(weighIn.id, weighIn);
      else skipped++;
    }
    return { weighIns: [...found.values()], skipped };
  },
};
