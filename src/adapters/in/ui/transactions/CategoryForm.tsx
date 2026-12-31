import { Banner, Button, Card, Select, Text, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import { AppError } from '../../../../domain/appError';
import { isBuiltIn, kindOf, type Category, type CategoryKind } from '../../../../domain/category';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';

const KINDS: readonly CategoryKind[] = ['spend', 'income', 'transfer'];

/** Adds a custom category to the user's profile, or changes an existing one. */
export const CategoryForm = ({ editing, onSaved }: { editing?: Category; onSaved: () => void }) => {
  const { categories, expenses } = useServices();
  const { t, errorText, categoryLabel } = useI18n();
  /** A built-in category may show a translation of its saved name. */
  const shownName = editing && categoryLabel(editing);
  const [name, setName] = useState(shownName ?? '');
  const [keywords, setKeywords] = useState(editing?.keywords.join(', ') ?? '');
  const [kind, setKind] = useState<CategoryKind>(editing ? kindOf(editing) : 'spend');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const typed = name.trim();
      // Saving other changes must not turn the translation into a name of the user's own.
      const input = { name: editing && typed === shownName ? editing.name : typed, keywords, kind };
      // The app compares saved names; also refuse the name another category is shown by.
      const others = (await expenses.categories()).filter((c) => c.id !== editing?.id);
      if (others.some((c) => categoryLabel(c).toLowerCase() === typed.toLowerCase())) throw new AppError('categoryNameTaken', { name: typed });
      await (editing ? categories.update(editing.id, input) : categories.add(input));
      if (!editing) {
        setName('');
        setKeywords('');
      }
      setError(null);
      onSaved();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={shownName ? t.categories.edit(shownName) : t.categories.new}>
      <form className="form-grid" onSubmit={submit}>
        <TextField label={t.categories.name} placeholder={t.categories.nameExample} value={name} onChange={(e) => setName(e.target.value)} required width="full" />
        <TextField
          label={t.categories.keywords}
          placeholder={t.categories.keywordsExample}
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          width="full"
        />
        {!(editing && isBuiltIn(editing.id)) && (
          <Select label={t.categories.type} value={kind} onChange={(v) => setKind(v as CategoryKind)} options={KINDS.map((k) => ({ value: k, label: t.categories.kind[k] }))} />
        )}
        <Button type="submit" disabled={busy}>{editing ? t.common.save : t.categories.add}</Button>
      </form>
      <Text muted>{t.categories.kindHint[kind]} {t.categories.keywordsHint}</Text>
      {error && <Banner tone="error">{error}</Banner>}
    </Card>
  );
};
