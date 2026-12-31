import { createServicesContext } from '../../shared/ui/servicesContext';
import type { ExpenseServices } from '../bootstrap/createExpenseServices';

export const { ServicesProvider: ExpenseServicesProvider, useServices } = createServicesContext<ExpenseServices>();
