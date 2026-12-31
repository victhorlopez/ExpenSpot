import { Banner, Button, Card, IconButton, ItemList, PageTitle, SegmentedButtons, Select, Table, TBody, Td, Text, TextField, Th, THead, Tr } from '@kit';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { ruleMatches, type BackfillChange, type BackfillScope, type CategoryRule, type RuleField, type RuleMatch } from '../../../../domain/categoryRules';
import type { Category } from '../../../../domain/category';
import type { Expense } from '../../../../domain/expense';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor, categoryName } from '../common/colors';
import { eur } from '../common/format';
import { useAsync } from '../common/useAsync';
import { useServices } from '../ServicesContext';

const MATCHES: { value: RuleMatch; label: string }[] = [
  { value: 'contains', label: 'contains' },
  { value: 'startsWith', label: 'starts with' },
  { value: 'equals', label: 'is exactly' },
  { value: 'regex', label: 'matches regex' },
];
const FIELDS: { value: RuleField; label: string }[] = [
  { value: 'any', label: 'Description or merchant' },
  { value: 'description', label: 'Description' },
  { value: 'merchant', label: 'Merchant' },
];
const SOURCE_LABEL = { history: 'same text before', rule: 'rule', keyword: 'keyword', none: '' } as const;

const describeCondition = (r: Pick<CategoryRule, 'field' | 'match'>) =>
  `${FIELDS.find((f) => f.value === r.field)?.label ?? r.field} ${MATCHES.find((m) => m.value === r.match)?.label ?? r.match}`;

export const RulesPage = () => {
  const { rules, expenses } = useServices();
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
      setError((e as Error).message);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>Category rules</PageTitle>
      </div>
      <Text muted>
        A new transaction gets the category of an earlier one with the same text. If there is none, the first
        matching rule below applies, then the category keywords. Matching ignores upper/lower case.
      </Text>

      {state.status === 'error' && <Banner tone="error">Could not load rules: {state.error.message}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {!data && <Card><Text muted>Loading…</Text></Card>}

      {data && (
        <>
          <RuleForm categories={data.categories} onSubmit={(input) => run(() => rules.add(input))} />

          <Card title="Rules">
            {data.list.length === 0 ? (
              <Text muted>No rules yet.</Text>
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
                        <span>{matches === 0 ? 'No matches' : `${matches} match${matches === 1 ? '' : 'es'}`}</span>
                      </>
                    ),
                    tooltip: `${describeCondition(r)} “${r.pattern}” → ${category}`,
                    actions: (
                      <>
                        <IconButton icon="up" label="Move up" disabled={i === 0} onClick={() => run(() => rules.move(r.id, 'up'))} />
                        <IconButton icon="down" label="Move down" disabled={i === data.list.length - 1} onClick={() => run(() => rules.move(r.id, 'down'))} />
                        <IconButton icon="delete" label="Delete rule" onClick={() => run(() => rules.remove(r.id))} />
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
    <Card title="New rule">
      <form className="form-grid roomy" onSubmit={submit}>
        <Select label="If" value={field} onChange={(v) => setField(v as RuleField)} options={FIELDS} />
        <Select label="Condition" value={match} onChange={(v) => setMatch(v as RuleMatch)} options={MATCHES} />
        <TextField label="Text" placeholder="e.g. airport" value={pattern} onChange={(e) => setPattern(e.target.value)} required width="full" />
        <Select
          label="Then category"
          placeholder="Choose…"
          value={categoryId}
          onChange={setCategoryId}
          options={categories.map((c) => ({ value: c.id, label: c.name }))}
        />
        <Button type="submit" disabled={!pattern.trim() || !categoryId}>Add rule</Button>
      </form>
      {pattern.trim() && (
        <Text muted>
          Matches {preview.length} existing transaction{preview.length === 1 ? '' : 's'}
          {preview.length > 0 && `: ${preview.slice(0, 5).map((e) => e.description).join(' · ')}${preview.length > 5 ? ' …' : ''}`}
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
  const [scope, setScope] = useState<BackfillScope>('uncategorized');
  const [changes, setChanges] = useState<BackfillChange[] | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const byId = useMemo(() => new Map(items.map((e) => [e.id, e])), [items]);

  // A stale preview would apply the wrong changes: drop it when rules or scope change.
  useEffect(() => setChanges(null), [scope, version]);

  const apply = async () => {
    const n = await rules.backfill(scope);
    setChanges(null);
    setDone(`Updated ${n} transaction${n === 1 ? '' : 's'}.`);
    onApplied();
  };

  return (
    <Card
      title="Backfill existing transactions"
      actions={<Button variant="tonal" onClick={async () => { setDone(null); setChanges(await rules.previewBackfill(scope)); }}>Preview</Button>}
    >
      <SegmentedButtons
        aria-label="Which transactions"
        value={scope}
        onChange={(v) => setScope(v as BackfillScope)}
        options={[
          { value: 'uncategorized', label: 'Only uncategorised' },
          { value: 'all', label: 'All (rules override)' },
        ]}
      />
      <Text muted>
        {scope === 'uncategorized'
          ? 'Fills uncategorised transactions using earlier ones with the same text, then rules, then keywords.'
          : 'Moves every transaction a rule matches into that rule’s category, even ones you categorised by hand.'}
      </Text>
      {done && <Banner>{done}</Banner>}
      {changes && changes.length === 0 && <Text muted>Nothing would change.</Text>}
      {changes && changes.length > 0 && (
        <>
          <div className="table-scroll">
            <Table>
              <THead>
                <Tr>
                  <Th>Date</Th>
                  <Th>Description</Th>
                  <Th>From</Th>
                  <Th>To</Th>
                  <Th>Why</Th>
                  <Th numeric>Amount</Th>
                </Tr>
              </THead>
              <TBody>
                {changes.map((c) => {
                  const e = byId.get(c.expenseId);
                  return (
                    <Tr key={c.expenseId}>
                      <Td>{e?.date}</Td>
                      <Td><div className="desc-cell">{e?.description}</div></Td>
                      <Td muted>{categoryName(categories, c.from)}</Td>
                      <Td>{categoryName(categories, c.to)}</Td>
                      <Td muted>{SOURCE_LABEL[c.source]}</Td>
                      <Td numeric>{e ? eur(e.amount.cents) : ''}</Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          </div>
          <div className="row end">
            <Button onClick={apply}>Apply {changes.length} change{changes.length === 1 ? '' : 's'}</Button>
          </div>
        </>
      )}
    </Card>
  );
};
