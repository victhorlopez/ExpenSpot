import { Banner, Button, Card, Icon, IconButton, ItemList, Modal, PageTitle, Select, Text } from '@kit';
import { useState } from 'react';
import type { CategoryUsage } from '../../../../application/ports/in';
import { isBuiltIn, kindOf, UNCATEGORIZED_ID, type Category } from '../../../../domain/category';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor } from '../common/colors';
import { useAsync } from '../common/useAsync';
import { useServices } from '../ServicesContext';
import { CategoryForm, KIND_LABEL } from './CategoryForm';

const NO_USAGE: CategoryUsage = { expenses: 0, rules: 0, budgets: 0 };
const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

export const CategoriesPage = () => {
  const { categories, expenses } = useServices();
  const [state, reload] = useAsync(
    async () => {
      const [list, usage] = await Promise.all([expenses.categories(), categories.usage()]);
      return { list, usage };
    },
    [categories, expenses],
  );
  const data = state.data;
  const [editing, setEditing] = useState<Category | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const showForm = adding || !!editing;
  const closeForm = () => {
    setEditing(null);
    setAdding(false);
  };

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>Categories</PageTitle>
        <Button variant={showForm ? 'outlined' : 'filled'} onClick={() => (showForm ? closeForm() : setAdding(true))}>
          {showForm ? 'Close' : <><Icon name="add" /> Add category</>}
        </Button>
      </div>

      {state.status === 'error' && <Banner tone="error">Could not load categories: {state.error.message}</Banner>}
      {!data && <Card><Text muted>Loading…</Text></Card>}

      {showForm && (
        <CategoryForm
          key={editing?.id ?? 'new'}
          editing={editing ?? undefined}
          onSaved={() => {
            closeForm();
            reload();
          }}
        />
      )}

      {data && (
        <Card>
          <ItemList
            divided
            items={data.list.map((c) => {
              const used = data.usage.get(c.id) ?? NO_USAGE;
              return {
                key: c.id,
                icon: categoryIcon(c.id),
                color: categoryColor(data.list, c.id),
                title: c.name,
                meta: (
                  <>
                    {c.id !== UNCATEGORIZED_ID && <span>{KIND_LABEL[kindOf(c)]}</span>}
                    <span>{plural(used.expenses, 'transaction')}</span>
                    {used.rules > 0 && <span>{plural(used.rules, 'rule')}</span>}
                    {c.keywords.length > 0 && <Text lines={1} title={c.keywords.join(', ')}>{c.keywords.join(', ')}</Text>}
                  </>
                ),
                actions: c.id !== UNCATEGORIZED_ID && (
                  <>
                    <IconButton icon="edit" label={`Edit ${c.name}`} onClick={() => { setAdding(false); setEditing(c); window.scrollTo({ top: 0 }); }} />
                    {!isBuiltIn(c.id) && <IconButton icon="delete" label={`Delete ${c.name}`} onClick={() => setDeleting(c)} />}
                  </>
                ),
              };
            })}
          />
        </Card>
      )}

      {data && deleting && (
        <DeleteDialog
          category={deleting}
          usage={data.usage.get(deleting.id) ?? NO_USAGE}
          others={data.list.filter((c) => c.id !== deleting.id)}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            closeForm();
            reload();
          }}
        />
      )}
    </div>
  );
};

const DeleteDialog = ({
  category,
  usage,
  others,
  onClose,
  onDeleted,
}: {
  category: Category;
  usage: CategoryUsage;
  others: readonly Category[];
  onClose: () => void;
  onDeleted: () => void;
}) => {
  const { categories } = useServices();
  const [moveTo, setMoveTo] = useState(UNCATEGORIZED_ID);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toNone = moveTo === UNCATEGORIZED_ID;

  const remove = async () => {
    setBusy(true);
    try {
      await categories.remove(category.id, moveTo);
      onDeleted();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal title={`Delete ${category.name}?`} onEscape={() => !busy && onClose()}>
      {(usage.expenses > 0 || usage.rules > 0) && (
        <Select
          label={`Move ${[usage.expenses && plural(usage.expenses, 'transaction'), usage.rules && !toNone && plural(usage.rules, 'rule')].filter(Boolean).join(' and ') || 'anything using it'} to`}
          value={moveTo}
          onChange={setMoveTo}
          options={others.map((c) => ({ value: c.id, label: c.name }))}
        />
      )}
      {usage.rules > 0 && toNone && <Text muted>{plural(usage.rules, 'rule')} for this category will be deleted.</Text>}
      {usage.budgets > 0 && <Text muted>{plural(usage.budgets, 'budget')} for this category will be deleted.</Text>}
      <Text muted>This cannot be undone.</Text>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="row end">
        <Button variant="text" autoFocus disabled={busy} onClick={onClose}>Cancel</Button>
        <Button disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete'}</Button>
      </div>
    </Modal>
  );
};
