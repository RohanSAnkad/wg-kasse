import { parseAmount } from '@wg-kasse/core';
import { useState, type FormEvent } from 'react';
import { categories, type Category, type Expense, type Member } from '../api';
import { useI18n } from '../i18n';

interface Props {
  members: Member[];
  meId: string;
  onSubmit: (expense: Omit<Expense, 'id'>) => Promise<unknown>;
}

const today = () => new Date().toISOString().slice(0, 10);

export function AddExpenseForm({ members, meId, onSubmit }: Props) {
  const { t } = useI18n();
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(meId);
  const [category, setCategory] = useState<Category>('groceries');
  const [spentOn, setSpentOn] = useState(today);
  const [split, setSplit] = useState<Set<string>>(() => new Set(members.map((m) => m.id)));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (id: string) =>
    setSplit((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function submit(event: FormEvent) {
    event.preventDefault();
    let amountCents: number;
    try {
      amountCents = parseAmount(amount);
      if (amountCents <= 0) throw new RangeError();
    } catch {
      setError(t('invalidAmount'));
      return;
    }
    if (split.size === 0) {
      setError(t('pickMembers'));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onSubmit({
        description: description.trim(),
        amountCents,
        paidBy,
        category,
        spentOn,
        split: { kind: 'equal', members: [...split] },
      });
      setDescription('');
      setAmount('');
    } catch {
      setError(t('error.generic'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit} aria-label={t('addExpense')}>
      <h2>{t('addExpense')}</h2>
      <label>
        {t('description')}
        <input
          required
          maxLength={120}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <div className="row">
        <label>
          {t('amount')} (€)
          <input
            inputMode="decimal"
            required
            placeholder="12,50"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </label>
        <label>
          {t('date')}
          <input
            type="date"
            required
            value={spentOn}
            onChange={(e) => setSpentOn(e.target.value)}
          />
        </label>
      </div>
      <div className="row">
        <label>
          {t('paidBy')}
          <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('category')}
          <select value={category} onChange={(e) => setCategory(e.target.value as Category)}>
            {categories.map((c) => (
              <option key={c} value={c}>
                {t(`category.${c}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset>
        <legend>{t('splitBetween')}</legend>
        {members.map((m) => (
          <label key={m.id} className="check">
            <input type="checkbox" checked={split.has(m.id)} onChange={() => toggle(m.id)} />
            {m.name}
          </label>
        ))}
      </fieldset>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy}>
        {t('save')}
      </button>
    </form>
  );
}
