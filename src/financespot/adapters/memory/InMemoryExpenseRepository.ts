import type { Expense } from '../../domain/expense';
import { InMemoryRecordStore } from '../../../shared/adapters/memory/InMemoryRecordStore';

export class InMemoryExpenseRepository extends InMemoryRecordStore<Expense> {}
