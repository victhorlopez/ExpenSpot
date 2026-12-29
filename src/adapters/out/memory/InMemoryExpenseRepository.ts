import type { Expense } from '../../../domain/expense';
import { InMemoryRecordStore } from './InMemoryRecordStore';

export class InMemoryExpenseRepository extends InMemoryRecordStore<Expense> {}
