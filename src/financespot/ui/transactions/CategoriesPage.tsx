import { Banner, Button, Card, Icon, IconButton, ItemList, Modal, PageTitle, Select, Text } from '@kit';
import { useState } from 'react';
import type { CategoryUsage } from '../../application/ports/in';
import { isBuiltIn, kindOf, UNCATEGORIZED_ID, type Category } from '../../domain/category';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor } from '../common/colors';
import { useAsync } from '../../../shared/ui/common/useAsync';
import { useI18n } from '../i18n/useI18n';
import { useServices } from '../ServicesContext';
import { CategoryForm } from './CategoryForm';

const NO_USAGE: CategoryUsage = { expenses: 0, rules: 0, budgets: 0 };

export const CategoriesPage = () => {
  const { categories, expenses } = useServices();
  const { t, errorText, categoryLabel } = useI18n();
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
        <PageTitle>{t.nav.categories}</PageTitle>
        <Button variant={showForm ? 'outlined' : 'filled'} onClick={() => (showForm ? closeForm() : setAdding(true))}>
          {showForm ? t.common.close : <><Icon name="add" /> {t.categories.add}</>}
        </Button>
      </div>

      {state.status === 'error' && <Banner tone="error">{t.categories.loadError(errorText(state.error))}</Banner>}
      {!data && <Card><Text muted>{t.common.loading}</Text></Card>}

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
                title: categoryLabel(c),
                meta: (
                  <>
                    {c.id !== UNCATEGORIZED_ID && <span>{t.categories.kind[kindOf(c)]}</span>}
                    <span>{t.categories.transactions(used.expenses)}</span>
                    {used.rules > 0 && <span>{t.categories.rules(used.rules)}</span>}
                    {c.keywords.length > 0 && <Text lines={1} title={c.keywords.join(', ')}>{c.keywords.join(', ')}</Text>}
                  </>
                ),
                actions: c.id !== UNCATEGORIZED_ID && (
                  <>
                    <IconButton icon="edit" label={t.categories.edit(categoryLabel(c))} onClick={() => { setAdding(false); setEditing(c); window.scrollTo({ top: 0 }); }} />
                    {!isBuiltIn(c.id) && <IconButton icon="delete" label={t.categories.delete(categoryLabel(c))} onClick={() => setDeleting(c)} />}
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
  const { t, errorText, categoryLabel, categoryOptions } = useI18n();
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
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Modal title={t.categories.deleteTitle(categoryLabel(category))} onEscape={() => !busy && onClose()}>
      {(usage.expenses > 0 || usage.rules > 0) && (
        <Select
          label={t.categories.moveTo(usage.expenses, toNone ? 0 : usage.rules)}
          value={moveTo}
          onChange={setMoveTo}
          options={categoryOptions(others)}
        />
      )}
      {usage.rules > 0 && toNone && <Text muted>{t.categories.rulesDeleted(usage.rules)}</Text>}
      {usage.budgets > 0 && <Text muted>{t.categories.budgetsDeleted(usage.budgets)}</Text>}
      <Text muted>{t.common.cannotUndo}</Text>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="row end">
        <Button variant="text" autoFocus disabled={busy} onClick={onClose}>{t.common.cancel}</Button>
        <Button disabled={busy} onClick={remove}>{busy ? t.common.deleting : t.common.delete}</Button>
      </div>
    </Modal>
  );
};
