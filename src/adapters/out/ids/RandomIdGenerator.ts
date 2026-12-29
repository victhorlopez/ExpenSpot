import type { IdGenerator } from '../../../application/ports/out';

export class RandomIdGenerator implements IdGenerator {
  next(): string {
    return crypto.randomUUID();
  }
}
