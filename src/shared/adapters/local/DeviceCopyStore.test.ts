import { describe, expect, it } from 'vitest';
import { InMemoryRecordStore } from '../memory/InMemoryRecordStore';
import { DeviceCopyStore, forgetDeviceCopy, hasDeviceCopy } from './DeviceCopyStore';

type Rec = { id: string; v: number };
const device = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
class Sheet extends InMemoryRecordStore<Rec> {
  online = true;
  sent: string[] = [];
  private check(what: string) {
    if (!this.online) throw new TypeError('Failed to fetch');
    this.sent.push(what);
  }
  override async saveMany(rs: Rec[]) {
    this.check(`save ${rs.map((r) => `${r.id}=${r.v}`)}`);
    await super.saveMany(rs);
  }
  override async removeMany(ids: readonly string[]) {
    this.check(`remove ${ids}`);
    await super.removeMany(ids);
  }
}
const byId = (rs: Rec[]) => [...rs].sort((a, b) => a.id.localeCompare(b.id));

describe('DeviceCopyStore', () => {
  it('sends changes at once when it can', async () => {
    const sheet = new Sheet([{ id: 'a', v: 1 }]);
    const store = new DeviceCopyStore('k', sheet, device());
    await store.save({ id: 'b', v: 2 });
    await store.remove('a');
    expect(sheet.sent).toEqual(['save b=2', 'remove a']);
    expect(store.waiting()).toBe(0);
    expect(await store.list()).toEqual([{ id: 'b', v: 2 }]);
  });

  it('sends an import in one request', async () => {
    const sheet = new Sheet();
    await new DeviceCopyStore('k', sheet, device()).saveMany([{ id: 'a', v: 1 }, { id: 'b', v: 2 }]);
    expect(sheet.sent).toEqual(['save a=1,b=2']);
  });

  it('keeps changes made without a connection and sends them later', async () => {
    const sheet = new Sheet([{ id: 'a', v: 1 }, { id: 'b', v: 1 }]);
    const store = new DeviceCopyStore('k', sheet, device());
    sheet.online = false;
    await store.save({ id: 'c', v: 3 });
    await store.remove('a');
    expect(store.waiting()).toBe(2);
    expect(byId(await store.list())).toEqual([{ id: 'b', v: 1 }, { id: 'c', v: 3 }]);
    await store.sync();
    expect(store.waiting()).toBe(2);
    sheet.online = true;
    await store.sync();
    expect(store.waiting()).toBe(0);
    expect(byId(await sheet.list())).toEqual([{ id: 'b', v: 1 }, { id: 'c', v: 3 }]);
  });

  it('works from the copy when not signed in, and sends it at the next sign-in', async () => {
    const storage = device();
    expect(hasDeviceCopy('k', storage)).toBe(false);
    await new DeviceCopyStore('k', new Sheet([{ id: 'a', v: 1 }]), storage).list();
    expect(hasDeviceCopy('k', storage)).toBe(true);

    const offline = new DeviceCopyStore<Rec>('k', undefined, storage);
    await offline.save({ id: 'a', v: 2 });
    await offline.sync();
    expect(offline.waiting()).toBe(1);

    // Meanwhile another device added something.
    const sheet = new Sheet([{ id: 'a', v: 1 }, { id: 'x', v: 9 }]);
    const back = new DeviceCopyStore('k', sheet, storage);
    expect(byId(await back.list())).toEqual([{ id: 'a', v: 2 }, { id: 'x', v: 9 }]);
    await back.sync();
    expect(byId(await sheet.list())).toEqual([{ id: 'a', v: 2 }, { id: 'x', v: 9 }]);
  });

  it('sends the newest version when a record changes while it is being sent', async () => {
    const sheet = new Sheet();
    const store = new DeviceCopyStore('k', sheet, device());
    await Promise.all([store.save({ id: 'a', v: 1 }), store.save({ id: 'a', v: 2 })]);
    expect(await sheet.list()).toEqual([{ id: 'a', v: 2 }]);
    expect(store.waiting()).toBe(0);
  });

  it('forgets the copy, but never unsent changes', async () => {
    const storage = device();
    const store = new DeviceCopyStore<Rec>('k', undefined, storage);
    await store.save({ id: 'a', v: 1 });
    forgetDeviceCopy('k', storage);
    expect(store.waiting()).toBe(1);
    await new DeviceCopyStore('k', new Sheet(), storage).sync();
    forgetDeviceCopy('k', storage);
    expect(hasDeviceCopy('k', storage)).toBe(false);
  });
});
