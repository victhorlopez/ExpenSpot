import { describe, expect, it } from 'vitest';
import { fromRows, toRows } from '../../../shared/adapters/google/rows';
import { InMemoryRecordStore } from '../../../shared/adapters/memory/InMemoryRecordStore';
import { zeppCsv } from '../../adapters/zepp/zeppCsv';
import type { HealthProfile, WeighIn } from '../../domain/health';
import { HealthService } from './HealthService';

const setup = () => {
  let n = 0;
  const weighIns = new InMemoryRecordStore<WeighIn>();
  const profiles = new InMemoryRecordStore<HealthProfile>();
  return { weighIns, svc: new HealthService({ weighIns, profiles, file: zeppCsv, ids: { next: () => `id-${++n}` } }) };
};

const CSV = `\uFEFFtime,weight,height,bmi,fatRate,bodyWaterRate,boneMass,metabolism,muscleRate,visceralFat
2026-12-30 06:30:00+0000,64.7,172.0,21.8,17.01331,56.92887,2.7305484,1358.0,50.961838,9.0
2026-12-31 08:30:00+0200,64.4,172.0,21.7,0.0,null,,0,0,0
2026-12-31 09:00:00+0000,4.2,172.0,1.4,null,null,null,null,null,null
`;

describe('HealthService', () => {
  it('reads Zepp Life’s export: figures, time zones and rows that are no weight', async () => {
    const { svc } = setup();
    const { fresh, known, skipped } = await svc.preview(CSV);
    expect([known, skipped]).toEqual([0, 1]);
    expect(fresh).toEqual([
      { id: 'zepp:1798612200', time: '2026-12-30T06:30:00.000Z', kg: 64.7, fatPct: 17.01, waterPct: 56.93, muscleKg: 50.96, boneKg: 2.73, visceralFat: 9, basalKcal: 1358 },
      { id: 'zepp:1798698600', time: '2026-12-31T06:30:00.000Z', kg: 64.4 },
    ]);
    await expect(svc.preview('date,steps\n2026-12-30,100')).rejects.toThrow('BODY');
    await expect(svc.preview('')).rejects.toThrow('BODY');
  });

  it('importing again adds nothing', async () => {
    const { svc } = setup();
    await svc.import((await svc.preview(CSV)).fresh);
    expect(await svc.preview(CSV)).toMatchObject({ fresh: [], known: 2 });
    expect((await svc.weighIns()).map((w) => w.kg)).toEqual([64.4, 64.7]); // newest first
  });

  it('correcting a weight keeps what the scale measured', async () => {
    const { svc } = setup();
    await svc.import((await svc.preview(CSV)).fresh);
    await svc.save({ id: 'zepp:1798612200', time: '2026-12-30T06:30:00.000Z', kg: 65, fatPct: 17 });
    expect((await svc.weighIns())[1]).toMatchObject({ id: 'zepp:1798612200', kg: 65, fatPct: 17, boneKg: 2.73 });
    await svc.save({ time: '2026-12-29T06:30:00.000Z', kg: 66 });
    expect((await svc.weighIns()).map((w) => w.id)).toEqual(['zepp:1798698600', 'zepp:1798612200', 'id-1']);
    await expect(svc.save({ time: '2026-12-29T06:30:00.000Z', kg: 0 })).rejects.toThrow('20 and 300');
  });

  it('pulls what is new, keeps corrections, and does not bring back what was deleted', async () => {
    const weighIns = new InMemoryRecordStore<WeighIn>();
    const profiles = new InMemoryRecordStore<HealthProfile>();
    const w = (id: string, day: string, kg: number): WeighIn => ({ id: `zepp:${id}`, time: `2026-12-${day}T06:30:00.000Z`, kg });
    const scale = [w('1', '01', 80), w('2', '10', 79)];
    const asked: number[] = [];
    const svc = new HealthService({ weighIns, profiles, file: zeppCsv, ids: { next: () => 'x' }, scale: { since: async (from) => { asked.push(from); return scale; } } });
    expect(svc.canPull).toBe(true);
    expect(await svc.pull()).toBe(2);
    await svc.save({ id: 'zepp:1', time: scale[0].time, kg: 80.5 });
    await svc.remove('zepp:2');
    await svc.saveProfile({ goalKg: 75 });
    // As it comes back from the spreadsheet.
    const [profile] = fromRows(toRows(await profiles.list())).records as unknown as HealthProfile[];
    await profiles.save(profile);
    scale.push(w('3', '12', 78.5));
    expect(await svc.pull()).toBe(1);
    expect((await svc.weighIns()).map((x) => [x.id, x.kg])).toEqual([['zepp:3', 78.5], ['zepp:1', 80.5]]);
    expect(await svc.profile()).toMatchObject({ goalKg: 75, removedIds: ['zepp:2'] });
    expect(asked).toEqual([0, Date.parse('2026-11-01T06:30:00.000Z')]);
    expect(setup().svc.canPull).toBe(false);
  });

  it('keeps one profile, and everything survives the spreadsheet', async () => {
    const { svc, weighIns } = setup();
    expect(await svc.profile()).toEqual({ id: 'profile' });
    await svc.saveProfile({ heightCm: 172, goalKg: 62 });
    await svc.saveProfile({ heightCm: 172 });
    expect(await svc.profile()).toEqual({ id: 'profile', heightCm: 172 });
    await svc.import((await svc.preview(CSV)).fresh);
    const saved = await weighIns.list();
    expect(fromRows(toRows(saved)).records).toEqual(saved);
  });

  it('keeps the goal and the diet settings when the other one is saved', async () => {
    const { svc } = setup();
    await svc.saveProfile({ heightCm: 172, goalKg: 62 });
    await svc.saveDiet({ sex: 'male', birthDate: '1995-01-01', target: 'lose' }, 173);
    await svc.saveProfile({ heightCm: 174, goalKg: 61 });
    const profile = await svc.profile();
    expect(profile).toEqual({ id: 'profile', heightCm: 174, goalKg: 61, diet: { sex: 'male', birthDate: '1995-01-01', target: 'lose' } });
    expect(fromRows(toRows([profile])).records).toEqual([profile]);
    await expect(svc.saveDiet({ ownKcal: 10 }, 173)).rejects.toThrow('500');
  });
});
