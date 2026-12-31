import type { BankDirectory, BankInfo } from '../../../application/ports/out';

/** The copy made by `npm run banks:update`; loaded only when a bank is looked up. */
export class BundledBankDirectory implements BankDirectory {
  private banks?: Promise<BankInfo[]>;

  list(): Promise<BankInfo[]> {
    return (this.banks ??= import('./banks.json').then(
      ({ default: byCountry }) =>
        Object.entries(byCountry as unknown as Record<string, [string, number][]>).flatMap(([country, banks]) =>
          banks.map(([name, maxDays]) => ({ name, country, maxDays })),
        ),
      (e) => {
        this.banks = undefined; // e.g. offline: try again next time
        throw e;
      },
    ));
  }
}
