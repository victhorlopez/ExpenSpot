import { Banner, Button, Card, IconButton, ItemList, PageTitle, SegmentedButtons, Select, Table, TBody, Td, Text, TextField, Th, THead, Tr } from '@kit';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { ruleMatches, type BackfillChange, type BackfillScope, type CategoryRule, type RuleField, type RuleMatch } from '../../../../domain/categoryRules';
import type { Category } from '../../../../domain/category';
import type { Expense } from '../../../../domain/expense';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor } from '../common/colors';
import { useAsync } from '../common/useAsync';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';

const MATCHES: readonly RuleMatch[] = ['contains', 'startsWith', 'equals', 'regex'];
const FIELDS: readonly RuleField[] = ['any', 'description', 'merchant'];

export const RulesPage = () => {
  const { rules, expenses } = useServices();
  const { t, errorText, categoryName } = useI18n();
  const describeCondition = (r: Pick<CategoryRule, 'field' | 'match'>) =>
    `${t.rules.field[r.field] ?? r.field} ${t.rules.match[r.match] ?? r.match}`;
  const [state, reload] = useAsync(
    async () => {
      const [list, categories, items] = await Promise.all([rules.list(), expenses.categories(), expenses.list()]);
      return { list, categories, items };
    },
    [rules, expenses],
  );
  const data = state.data;
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setError(null);
      reload();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{t.rules.title}</PageTitle>
      </div>
      <Text muted>{t.rules.intro}</Text>

      {state.status === 'error' && <Banner tone="error">{t.rules.loadError(errorText(state.error))}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {!data && <Card><Text muted>{t.common.loading}</Text></Card>}

      {data && (
        <>
          <RuleForm categories={data.categories} onSubmit={(input) => run(() => rules.add(input))} />

          <Card title={t.nav.rules}>
            {data.list.length === 0 ? (
              <Text muted>{t.rules.none}</Text>
            ) : (
              <ItemList
                numbered
                divided
                items={data.list.map((r, i) => {
                  const matches = data.items.filter((e) => ruleMatches(r, e)).length;
                  const category = categoryName(data.categories, r.categoryId);
                  return {
                    key: r.id,
                    icon: categoryIcon(r.categoryId),
                    color: categoryColor(data.categories, r.categoryId),
                    title: <>{r.pattern} <Text muted>→ {category}</Text></>,
                    meta: (
                      <>
                        <span>{describeCondition(r)}</span>
                        <span>{t.rules.matches(matches)}</span>
                      </>
                    ),
                    tooltip: `${describeCondition(r)} “${r.pattern}” → ${category}`,
                    actions: (
                      <>
                        <IconButton icon="up" label={t.rules.moveUp} disabled={i === 0} onClick={() => run(() => rules.move(r.id, 'up'))} />
                        <IconButton icon="down" label={t.rules.moveDown} disabled={i === data.list.length - 1} onClick={() => run(() => rules.move(r.id, 'down'))} />
                        <IconButton icon="delete" label={t.rules.delete} onClick={() => run(() => rules.remove(r.id))} />
                      </>
                    ),
                  };
                })}
              />
            )}
          </Card>

          <Backfill
            items={data.items}
            categories={data.categories}
            version={data.list}
            onApplied={reload}
          />
        </>
      )}
    </div>
  );
};

const RuleForm = ({
  categories,
  onSubmit,
}: {
  categories: Category[];
  onSubmit: (input: { field: RuleField; match: RuleMatch; pattern: string; categoryId: string }) => Promise<void>;
}) => {
  const { rules } = useServices();
  const { t, categoryOptions, storedText } = useI18n();
  const [params, setParams] = useSearchParams();
  const [field, setField] = useState<RuleField>('any');
  const [match, setMatch] = useState<RuleMatch>('contains');
  const [pattern, setPattern] = useState(params.get('pattern') ?? '');
  const [categoryId, setCategoryId] = useState(params.get('category') ?? '');
  const [preview, setPreview] = useState<Expense[]>([]);

  // Prefill from "Create rule" on the Transactions page, once.
  useEffect(() => {
    if (params.has('pattern') || params.has('category'))
      setParams((p) => { const q = new URLSearchParams(p); q.delete('pattern'); q.delete('category'); return q; }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => rules.matches({ field, match, pattern }).then((m) => live && setPreview(m)), 200);
    return () => { live = false; clearTimeout(t); };
  }, [rules, field, match, pattern]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await onSubmit({ field, match, pattern, categoryId });
    setPattern('');
  };

  return (
    <Card title={t.rules.new}>
      <form className="form-grid roomy" onSubmit={submit}>
        <Select label={t.rules.if} value={field} onChange={(v) => setField(v as RuleField)} options={FIELDS.map((f) => ({ value: f, label: t.rules.field[f] }))} />
        <Select label={t.rules.condition} value={match} onChange={(v) => setMatch(v as RuleMatch)} options={MATCHES.map((m) => ({ value: m, label: t.rules.match[m] }))} />
        <TextField label={t.rules.text} placeholder={t.rules.textExample} value={pattern} onChange={(e) => setPattern(e.target.value)} required width="full" />
        <Select
          label={t.rules.thenCategory}
          placeholder={t.common.choose}
          value={categoryId}
          onChange={setCategoryId}
          options={categoryOptions(categories)}
        />
        <Button type="submit" disabled={!pattern.trim() || !categoryId}>{t.rules.add}</Button>
      </form>
      {pattern.trim() && (
        <Text muted>
          {t.rules.preview(preview.length)}
          {preview.length > 0 && `: ${preview.slice(0, 5).map((e) => storedText(e.description)).join(' · ')}${preview.length > 5 ? ' …' : ''}`}
        </Text>
      )}
    </Card>
  );
};

const Backfill = ({
  items,
  categories,
  version,
  onApplied,
}: {
  items: Expense[];
  categories: Category[];
  version: unknown;
  onApplied: () => void;
}) => {
  const { rules } = useServices();
  const { t, eur, categoryName, storedText } = useI18n();
  const [scope, setScope] = useState<BackfillScope>('uncategorized');
  const [changes, setChanges] = useState<BackfillChange[] | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const byId = useMemo(() => new Map(items.map((e) => [e.id, e])), [items]);

  // A stale preview would apply the wrong changes: drop it when rules or scope change.
  useEffect(() => setChanges(null), [scope, version]);

  const apply = async () => {
    const n = await rules.backfill(scope);
    setChanges(null);
    setDone(t.rules.updated(n));
    onApplied();
  };

  return (
    <Card
      title={t.rules.backfill}
      actions={<Button variant="tonal" onClick={async () => { setDone(null); setChanges(await rules.previewBackfill(scope)); }}>{t.rules.showPreview}</Button>}
    >
      <SegmentedButtons
        aria-label={t.rules.whichTransactions}
        value={scope}
        onChange={(v) => setScope(v as BackfillScope)}
        options={[
          { value: 'uncategorized', label: t.rules.onlyUncategorized },
          { value: 'all', label: t.rules.all },
        ]}
      />
      <Text muted>
        {scope === 'uncategorized' ? t.rules.uncategorizedHint : t.rules.allHint}
      </Text>
      {done && <Banner>{done}</Banner>}
      {changes && changes.length === 0 && <Text muted>{t.rules.noChanges}</Text>}
      {changes && changes.length > 0 && (
        <>
          <div className="table-scroll">
            <Table>
              <THead>
                <Tr>
                  <Th>{t.common.date}</Th>
                  <Th>{t.common.description}</Th>
                  <Th>{t.rules.from}</Th>
                  <Th>{t.rules.to}</Th>
                  <Th>{t.rules.why}</Th>
                  <Th numeric>{t.common.amount}</Th>
                </Tr>
              </THead>
              <TBody>
                {changes.map((c) => {
                  const e = byId.get(c.expenseId);
                  return (
                    <Tr key={c.expenseId}>
                      <Td>{e?.date}</Td>
                      <Td><div className="desc-cell">{e && storedText(e.description)}</div></Td>
                      <Td muted>{categoryName(categories, c.from)}</Td>
                      <Td>{categoryName(categories, c.to)}</Td>
                      <Td muted>{t.rules.source[c.source]}</Td>
                      <Td numeric>{e ? eur(e.amount.cents) : ''}</Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          </div>
          <div className="row end">
            <Button onClick={apply}>{t.rules.apply(changes.length)}</Button>
          </div>
        </>
      )}
    </Card>
  );
};
