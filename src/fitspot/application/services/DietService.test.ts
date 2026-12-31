import { describe, expect, it } from 'vitest';
import { fromRows, toRows } from '../../../shared/adapters/google/rows';
import { InMemoryRecordStore } from '../../../shared/adapters/memory/InMemoryRecordStore';
import type { Food } from '../../domain/diet';
import { DietService } from './DietService';

const rice = { name: ' Rice ', unit: 'g', protein: 6.8, fat: 0.6, carbs: 77.7, amount: 0 } as const;

describe('DietService', () => {
  it('keeps foods, their amounts and the extra apart', async () => {
    let n = 0;
    const store = new InMemoryRecordStore<Food>();
    const svc = new DietService({ foods: store, ids: { next: () => `id-${++n}` } });
    expect(await svc.extra()).toEqual({ protein: 0, fat: 0, carbs: 0 });
    await svc.addFoods([rice, { ...rice, name: 'Egg', unit: 'piece' }]);
    await svc.setAmount('id-1', 200);
    await svc.saveExtra({ protein: 10, fat: 0, carbs: 5 });
    expect((await svc.foods()).map((f) => [f.id, f.name, f.amount])).toEqual([['id-1', 'Rice', 200], ['id-2', 'Egg', 0]]);
    expect(await svc.extra()).toEqual({ protein: 10, fat: 0, carbs: 5 });
    await expect(svc.setAmount('id-1', NaN)).rejects.toThrow('amount');
    expect(fromRows(toRows(await store.list())).records).toEqual(await store.list());
    await svc.removeFood('id-1');
    expect((await svc.foods()).map((f) => f.id)).toEqual(['id-2']);
  });
});
