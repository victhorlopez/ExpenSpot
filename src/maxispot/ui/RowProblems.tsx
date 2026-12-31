import { Banner, Button, Text } from '@kit';
import { useState } from 'react';
import type { RowProblem } from '../../shared/adapters/google/SheetsRecordStore';
import { useI18n } from '../../shared/ui/i18n/useI18n';

/** With a renamed column it can be every row. */
const SHOWN = 10;

/** Says which rows of an app's spreadsheet are left out, and why. */
export const RowProblems = ({ problems, sheetUrl }: { problems: readonly RowProblem[]; sheetUrl?: string }) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!problems.length) return null;
  return (
    <Banner tone="warning">
      <span><strong>{t.rows.title(problems.length)}</strong> {t.rows.text(problems.length)}</span>
      <Button variant="outlined" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t.rows.hide : t.rows.show}</Button>
      {sheetUrl && (
        <Button asChild variant="outlined" size="sm">
          <a href={sheetUrl} target="_blank" rel="noreferrer">{t.account.openSheet}</a>
        </Button>
      )}
      {open && (
        <div className="row-problems">
          {problems.slice(0, SHOWN).map((p) => (
            <Text as="p" key={`${p.tab}:${p.row}`}>{t.rows.where(p.tab, p.row)} {t.rows.why[p.problem](p.column)}</Text>
          ))}
          {problems.length > SHOWN && <p>{t.rows.more(problems.length - SHOWN)}</p>}
          <p>{t.rows.fix}</p>
        </div>
      )}
    </Banner>
  );
};
