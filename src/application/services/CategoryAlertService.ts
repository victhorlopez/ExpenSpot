import { evaluateAlerts, validateAlert, type AlertStatus, type CategoryAlert } from '../../domain/categoryAlerts';
import type { CategoryAlertUseCases, NewAlertInput } from '../ports/in';
import type { CategoryAlertRepository, CategoryRepository, ExpenseRepository, IdGenerator } from '../ports/out';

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
    const [alerts, expenses] = await Promise.all([this.d.alerts.list(), this.d.expenses.list()]);
    return evaluateAlerts(alerts, expenses, this.now());
  }

  async save(input: NewAlertInput): Promise<CategoryAlert> {
    const categories = await this.d.categories.list();
    if (!categories.some((c) => c.id === input.categoryId)) throw new Error(`Unknown category: ${input.categoryId}`);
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
