import type { PendingScanStore } from '../../../application/ports/out';
import type { PendingScan } from '../../../domain/pendingScan';

/** For demo mode and tests: forgets everything on reload. */
export class InMemoryPendingScanStore implements PendingScanStore {
  private readonly rows = new Map<string, { scan: PendingScan; image: Blob }>();

  async list() {
    return [...this.rows.values()].map((r) => r.scan);
  }
  async add(scan: PendingScan, image: Blob) {
    this.rows.set(scan.id, { scan, image });
  }
  async image(id: string) {
    return this.rows.get(id)?.image;
  }
  async remove(id: string) {
    this.rows.delete(id);
  }
  async clear() {
    this.rows.clear();
  }
}
