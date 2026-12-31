import { createServicesContext } from '../../shared/ui/servicesContext';
import type { FitServices } from '../bootstrap/createFitServices';

export const { ServicesProvider: FitServicesProvider, useServices } = createServicesContext<FitServices>();
