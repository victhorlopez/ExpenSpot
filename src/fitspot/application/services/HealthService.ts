import { checkDiet, type DietSettings } from '../../domain/diet';
import { byTime, checkProfile, checkWeighIn, type HealthProfile, type WeighIn } from '../../domain/health';
import type { HealthUseCases, WeighInInput, WeighInPreview } from '../ports/in';
import type { IdGenerator } from '../../../shared/application/ports';
import type { HealthProfileRepository, ScaleRecords, WeighInFileReader, WeighInRepository } from '../ports/out';

const PROFILE_ID = 'profile';
/** The scale may send older weigh-ins late, when the phone was not near. */
const LATE = 30 * 86_400_000;
const fromZepp = (id: string) => id.startsWith('zepp:');

export class HealthService implements HealthUseCases {
  constructor(
    private readonly d: { weighIns: WeighInRepository; profiles: HealthProfileRepository; file: WeighInFileReader; scale?: ScaleRecords; ids: IdGenerator },
  ) {}

  async weighIns(): Promise<WeighIn[]> {
    return byTime(await this.d.weighIns.list()).reverse();
  }

  async save({ id, ...input }: WeighInInput): Promise<void> {
    const existing = id ? (await this.d.weighIns.list()).find((w) => w.id === id) : undefined;
    // What the scale measured besides stays.
    const weighIn: WeighIn = { ...existing, ...input, id: existing?.id ?? this.d.ids.next() };
    checkWeighIn(weighIn);
    await this.d.weighIns.save(weighIn);
  }

  async remove(id: string): Promise<void> {
    if (fromZepp(id)) {
      const profile = await this.profile();
      await this.d.profiles.save({ ...profile, removedIds: [...new Set([...(profile.removedIds ?? []), id])] });
    }
    await this.d.weighIns.remove(id);
  }

  async preview(file: string): Promise<WeighInPreview> {
    const { weighIns, skipped } = this.d.file.read(file);
    const fresh = await this.unknown(weighIns, await this.d.weighIns.list());
    return { fresh, known: weighIns.length - fresh.length, skipped };
  }

  async import(weighIns: readonly WeighIn[]): Promise<void> {
    if (weighIns.length) await this.d.weighIns.saveMany([...weighIns]);
  }

  get canPull(): boolean {
    return !!this.d.scale;
  }

  async pull(): Promise<number> {
    if (!this.d.scale) return 0;
    const have = await this.d.weighIns.list();
    const newest = byTime(have.filter((w) => fromZepp(w.id))).at(-1);
    const fresh = await this.unknown(await this.d.scale.since(newest ? Date.parse(newest.time) - LATE : 0), have);
    await this.import(fresh);
    return fresh.length;
  }

  /** Neither here already nor deleted before. */
  private async unknown(weighIns: readonly WeighIn[], have: readonly WeighIn[]): Promise<WeighIn[]> {
    const known = new Set([...have.map((w) => w.id), ...((await this.profile()).removedIds ?? [])]);
    return byTime(weighIns.filter((w) => !known.has(w.id)));
  }

  async profile(): Promise<HealthProfile> {
    const saved = (await this.d.profiles.list()).find((p) => p.id === PROFILE_ID);
    if (!saved) return { id: PROFILE_ID };
    // The spreadsheet keeps lists as JSON text.
    const removed = saved.removedIds as unknown;
    return typeof removed === 'string' ? { ...saved, removedIds: removed ? (JSON.parse(removed) as string[]) : [] } : saved;
  }

  async saveProfile({ heightCm, goalKg }: Pick<HealthProfile, 'heightCm' | 'goalKg'>): Promise<void> {
    await this.change({ heightCm, goalKg });
  }

  async saveDiet(diet: DietSettings, heightCm: number | undefined): Promise<void> {
    checkDiet(diet, new Date().toISOString().slice(0, 10));
    await this.change({ diet, heightCm });
  }

  /** Everything else in the profile stays. */
  private async change(changes: Partial<HealthProfile>): Promise<void> {
    const next: HealthProfile = { ...(await this.profile()), ...changes };
    checkProfile(next);
    await this.d.profiles.save(next);
  }
}
