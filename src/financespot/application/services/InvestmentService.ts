import { monthlySavings } from '../../domain/projection';
import type { InvestmentOutlook, InvestmentUseCases } from '../ports/in';
import type { SpendSource } from '../sources/SpendSource';

export class InvestmentService implements InvestmentUseCases {
  constructor(
    private readonly d: {
      /** The same source as the Overview, so both show the same savings. */
      source: SpendSource;
      now?: () => Date;
    },
  ) {}

  async outlook(): Promise<InvestmentOutlook> {
    const now = this.d.now?.() ?? new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return {
      currentMonth,
      savings: monthlySavings(await this.d.source.items(), currentMonth),
      // Until there is a portfolio, whose value goes here.
      startCents: 0,
    };
  }
}
