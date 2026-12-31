import { ExpenseError } from '../../domain/expenseError';
import { kindOf } from '../../domain/category';
import { ALL_SPENDING_ID, evaluateAlerts, validateAlert, type AlertStatus, type CategoryAlert } from '../../domain/categoryAlerts';
import type { CategoryAlertUseCases, NewAlertInput } from '../ports/in';
import type { IdGenerator } from '../../../shared/application/ports';
import type { CategoryAlertRepository, CategoryRepository, ExpenseRepository } from '../ports/out';

export class CategoryAlertService implements CategoryAlertUseCases {
  constructor(
    private readonly d: {
      alerts: CategoryAlertRepository;
      categories: CategoryRepository;
      expenses: ExpenseRepository;
      ids: IdGenerator;
      now?: () => Date;
    },
  ) {}

  async list(): Promise<CategoryAlert[]> {
    return this.d.alerts.list();
  }

  async status(): Promise<AlertStatus[]> {
    const [alerts, expenses, categories] = await Promise.all([
      this.d.alerts.list(),
      this.d.expenses.list(),
      this.d.categories.list(),
    ]);
    return evaluateAlerts(alerts, expenses, this.now(), categories);
  }

  async save(input: NewAlertInput): Promise<CategoryAlert> {
    if (input.categoryId !== ALL_SPENDING_ID) {
      const category = (await this.d.categories.list()).find((c) => c.id === input.categoryId);
      if (!category) throw new ExpenseError('categoryUnknown', { id: input.categoryId });
      if (kindOf(category) !== 'spend') throw new ExpenseError('budgetSpendOnly');
    }
    const existing = input.id ? (await this.d.alerts.list()).find((a) => a.id === input.id) : undefined;
    const alert: CategoryAlert = {
      id: existing?.id ?? this.d.ids.next(),
      categoryId: input.categoryId,
      period: input.period,
      limitCents: Number(input.limitCents),
      warnAt: Number(input.warnAt ?? 0.8),
      createdAt: existing?.createdAt ?? this.now().toISOString(),
    };
    validateAlert(alert);
    await this.d.alerts.save(alert);
    return alert;
  }

  async remove(id: string): Promise<void> {
    await this.d.alerts.remove(id);
  }

  private now() {
    return this.d.now?.() ?? new Date();
  }
}
