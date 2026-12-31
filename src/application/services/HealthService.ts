import { byTime, checkProfile, checkWeighIn, type HealthProfile, type WeighIn } from '../../domain/health';
import type { HealthUseCases, WeighInInput, WeighInPreview } from '../ports/in';
import type { HealthProfileRepository, IdGenerator, WeighInFileReader, WeighInRepository } from '../ports/out';

const PROFILE_ID = 'profile';

export class HealthService implements HealthUseCases {
  constructor(
    private readonly d: { weighIns: WeighInRepository; profiles: HealthProfileRepository; file: WeighInFileReader; ids: IdGenerator },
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
    await this.d.weighIns.remove(id);
  }

  async preview(file: string): Promise<WeighInPreview> {
    const { weighIns, skipped } = this.d.file.read(file);
    const have = new Set((await this.d.weighIns.list()).map((w) => w.id));
    const fresh = byTime(weighIns.filter((w) => !have.has(w.id)));
    return { fresh, known: weighIns.length - fresh.length, skipped };
  }

  async import(weighIns: readonly WeighIn[]): Promise<void> {
    if (weighIns.length) await this.d.weighIns.saveMany([...weighIns]);
  }

  async profile(): Promise<HealthProfile> {
    return (await this.d.profiles.list()).find((p) => p.id === PROFILE_ID) ?? { id: PROFILE_ID };
  }

  async saveProfile(profile: Omit<HealthProfile, 'id'>): Promise<void> {
    const next = { ...profile, id: PROFILE_ID };
    checkProfile(next);
    await this.d.profiles.save(next);
  }
}
