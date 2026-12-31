import { Banner, Button, Card, Select, Text, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import { isBuiltIn, kindOf, type Category, type CategoryKind } from '../../../../domain/category';
import { useServices } from '../ServicesContext';

export const KIND_LABEL: Record<CategoryKind, string> = { spend: 'Spending', income: 'Income', transfer: 'Transfer' };
const KIND_HINT: Record<CategoryKind, string> = {
  spend: 'Money coming into this category counts as a refund and lowers its spending.',
  income: 'Counts as income, not as spending.',
  transfer: 'Money moved between your own accounts: counts as neither spending nor income.',
};
const KINDS = (Object.keys(KIND_LABEL) as CategoryKind[]).map((value) => ({ value, label: KIND_LABEL[value] }));

/** Adds a custom category to the user's profile, or changes an existing one. */
export const CategoryForm = ({ editing, onSaved }: { editing?: Category; onSaved: () => void }) => {
  const { categories } = useServices();
  const [name, setName] = useState(editing?.name ?? '');
  const [keywords, setKeywords] = useState(editing?.keywords.join(', ') ?? '');
  const [kind, setKind] = useState<CategoryKind>(editing ? kindOf(editing) : 'spend');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const input = { name, keywords, kind };
      await (editing ? categories.update(editing.id, input) : categories.add(input));
      if (!editing) {
        setName('');
        setKeywords('');
      }
      setError(null);
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={editing ? `Edit ${editing.name}` : 'New category'}>
      <form className="form-grid" onSubmit={submit}>
        <TextField label="Name" placeholder="e.g. Pets" value={name} onChange={(e) => setName(e.target.value)} required width="full" />
        <TextField
          label="Keywords (optional)"
          placeholder="fressnapf, vet"
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          width="full"
        />
        {!(editing && isBuiltIn(editing.id)) && (
          <Select label="Type" value={kind} onChange={(v) => setKind(v as CategoryKind)} options={KINDS} />
        )}
        <Button type="submit" disabled={busy}>{editing ? 'Save' : 'Add category'}</Button>
      </form>
      <Text muted>{KIND_HINT[kind]} Keywords are matched against descriptions to auto-classify new transactions.</Text>
      {error && <Banner tone="error">{error}</Banner>}
    </Card>
  );
};
