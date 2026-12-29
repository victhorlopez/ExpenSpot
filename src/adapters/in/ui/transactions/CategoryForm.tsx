import { Banner, Button, Card, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import { useServices } from '../ServicesContext';

/** Adds a custom category to the user's profile. */
export const CategoryForm = ({ onAdded }: { onAdded: () => void }) => {
  const { expenses } = useServices();
  const [name, setName] = useState('');
  const [keywords, setKeywords] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await expenses.addCategory(name, keywords);
      setName('');
      setKeywords('');
      setError(null);
      onAdded();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="New category">
      <form className="form-grid" onSubmit={submit}>
        <TextField label="Name" placeholder="e.g. Pets" value={name} onChange={(e) => setName(e.target.value)} required width="full" />
        <TextField
          label="Keywords (optional)"
          placeholder="fressnapf, vet"
          value={keywords}
          onChange={(e) => setKeywords(e.target.value)}
          width="full"
        />
        <Button type="submit" disabled={busy}>Add category</Button>
      </form>
      <span className="muted">Keywords are matched against descriptions to auto-classify new expenses.</span>
      {error && <Banner tone="error">{error}</Banner>}
    </Card>
  );
};
