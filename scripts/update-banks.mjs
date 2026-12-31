// Refreshes the list of banks Enable Banking can reach: npm run banks:update
// It is the list behind https://enablebanking.com/open-banking-apis, which needs no
// account. The app ships a copy because browsers may not read it from another site.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../src/financespot/adapters/enablebanking/banks.json', import.meta.url));
const DAY = 86_400;

const res = await fetch('https://enablebanking.com/api/aspsps');
if (!res.ok) throw new Error(`Enable Banking answered ${res.status}`);
const { aspsps } = await res.json();

/** Country → [name, longest approval in days][] */
const banks = {};
for (const { name, country, psu_types, maximum_consent_validity: seconds } of aspsps) {
  if (!name || !/^[A-Z]{2}$/.test(country) || !psu_types?.includes('personal')) continue;
  (banks[country] ??= []).push([name, Math.floor((seconds || 90 * DAY) / DAY)]);
}
const count = Object.values(banks).flat().length;
// A changed format must not empty the list unnoticed.
if (count < 500) throw new Error(`Only ${count} banks found; the list was left as it is.`);

const lines = Object.keys(banks)
  .sort()
  .map((c) => `${JSON.stringify(c)}: ${JSON.stringify(banks[c].sort((a, b) => a[0].localeCompare(b[0], 'en')))}`);
writeFileSync(FILE, `{\n${lines.join(',\n')}\n}\n`);
console.log(`${count} banks in ${lines.length} countries.`);
