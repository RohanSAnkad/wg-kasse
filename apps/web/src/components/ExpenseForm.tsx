import { Trash2 } from 'lucide-react';
import { formatCents, parseAmount, splitAmount, type Split } from '@wg-kasse/core';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { categories, type Category, type Expense, type Member } from '../api';
import { intlLocale, useI18n } from '../i18n';
import { Avatar } from './Avatar';
import { CategoryIcon } from './CategoryIcon';

export type ExpenseInput = Omit<Expense, 'id'>;
type SplitMode = Split['kind'];

interface Props {
  members: Member[];
  meId: string;
  /** When given, the form edits this expense instead of adding a new one. */
  initial?: Expense;
  onSubmit: (expense: ExpenseInput) => Promise<unknown>;
  onCancel?: () => void;
  onDelete?: () => void;
}

const today = () => new Date().toISOString().slice(0, 10);
const centsToInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

function initialSplitState(members: Member[], split?: Split) {
  const included = new Set(members.map((m) => m.id));
  const shares: Record<string, string> = Object.fromEntries(members.map((m) => [m.id, '1']));
  const exact: Record<string, string> = Object.fromEntries(members.map((m) => [m.id, '']));
  if (split?.kind === 'equal') {
    included.clear();
    split.members.forEach((id) => included.add(id));
  } else if (split?.kind === 'shares') {
    for (const m of members) shares[m.id] = String(split.shares[m.id] ?? 0);
  } else if (split?.kind === 'exact') {
    for (const m of members) {
      const cents = split.amounts[m.id];
      exact[m.id] = cents ? centsToInput(cents) : '';
    }
  }
  return { included, shares, exact };
}

export function ExpenseForm({ members, meId, initial, onSubmit, onCancel, onDelete }: Props) {
  const { t, locale } = useI18n();
  const start = useMemo(() => initialSplitState(members, initial?.split), [members, initial]);
  const [description, setDescription] = useState(initial?.description ?? '');
  const [amount, setAmount] = useState(initial ? centsToInput(initial.amountCents) : '');
  const [paidBy, setPaidBy] = useState(initial?.paidBy ?? meId);
  const [category, setCategory] = useState<Category>(initial?.category ?? 'groceries');
  const [spentOn, setSpentOn] = useState(initial?.spentOn ?? today);
  const [mode, setMode] = useState<SplitMode>(initial?.split.kind ?? 'equal');
  const [included, setIncluded] = useState<Set<string>>(start.included);
  const [shares, setShares] = useState(start.shares);
  const [exact, setExact] = useState(start.exact);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A flatmate who joins while the form is open is included by default, like everyone else.
  const known = useRef(new Set(members.map((m) => m.id)));
  useEffect(() => {
    const joined = members.map((m) => m.id).filter((id) => !known.current.has(id));
    if (joined.length === 0) return;
    joined.forEach((id) => known.current.add(id));
    setIncluded((prev) => new Set([...prev, ...joined]));
    setShares((prev) => ({ ...Object.fromEntries(joined.map((id) => [id, '1'])), ...prev }));
    setExact((prev) => ({ ...Object.fromEntries(joined.map((id) => [id, ''])), ...prev }));
  }, [members]);

  const toggle = (id: string) =>
    setIncluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  function buildSplit(): Split {
    if (mode === 'equal') {
      if (included.size === 0) throw new Error(t('pickMembers'));
      return { kind: 'equal', members: [...included] };
    }
    if (mode === 'shares') {
      const parsed = Object.fromEntries(
        Object.entries(shares).map(([id, v]) => [id, v.trim() === '' ? 0 : Number(v)]),
      );
      if (Object.values(parsed).some((v) => !Number.isInteger(v) || v < 0)) {
        throw new Error(t('invalidShares'));
      }
      if (Object.values(parsed).every((v) => v === 0)) throw new Error(t('pickMembers'));
      return { kind: 'shares', shares: parsed };
    }
    const amounts: Record<string, number> = {};
    for (const [id, v] of Object.entries(exact)) {
      if (v.trim() === '') continue;
      try {
        amounts[id] = parseAmount(v);
      } catch {
        throw new Error(t('invalidAmount'));
      }
    }
    if (Object.keys(amounts).length === 0) throw new Error(t('pickMembers'));
    return { kind: 'exact', amounts };
  }

  // Live preview of each person's share, so uneven splits are easy to check before saving.
  const preview = useMemo(() => {
    try {
      const total = parseAmount(amount);
      return splitAmount(total, buildSplit());
    } catch {
      return null;
    }
  }, [amount, mode, included, shares, exact]);

  const exactRemaining = useMemo(() => {
    if (mode !== 'exact') return null;
    try {
      const total = parseAmount(amount);
      const assigned = Object.values(exact)
        .filter((v) => v.trim() !== '')
        .reduce((sum, v) => sum + parseAmount(v), 0);
      return total - assigned;
    } catch {
      return null;
    }
  }, [mode, amount, exact]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    let amountCents: number;
    let split: Split;
    try {
      amountCents = parseAmount(amount);
      if (amountCents <= 0) throw new RangeError();
    } catch {
      setError(t('invalidAmount'));
      return;
    }
    try {
      split = buildSplit();
      splitAmount(amountCents, split);
    } catch (e) {
      setError(
        mode === 'exact' && e instanceof RangeError ? t('exactMismatch') : (e as Error).message,
      );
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
        split,
      });
      if (!initial) {
        setDescription('');
        setAmount('');
      }
    } catch {
      setError(t('error.generic'));
    } finally {
      setBusy(false);
    }
  }

  const fmt = (cents: number) => formatCents(cents, intlLocale[locale]);
  const title = initial ? t('editExpense') : t('addExpense');

  return (
    <form className="form expense-form" onSubmit={submit} aria-label={title}>
      <h2>{title}</h2>
      <label className="amount">
        {t('amount')} (€)
        <input
          inputMode="decimal"
          required
          autoComplete="off"
          placeholder="12,50"
          data-autofocus={initial ? undefined : true}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </label>
      <div className="row">
        <label className="grow">
          {t('description')}
          <input
            required
            maxLength={120}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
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
      <fieldset>
        <legend>{t('category')}</legend>
        <div className="categories">
          {categories.map((c) => (
            <label key={c} className={category === c ? 'active' : ''}>
              <input
                type="radio"
                name="category"
                value={c}
                checked={category === c}
                onChange={() => setCategory(c)}
              />
              <CategoryIcon category={c} />
              {t(`category.${c}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t('paidBy')}</legend>
        <div className="people">
          {members.map((m) => (
            <label key={m.id} className={paidBy === m.id ? 'active' : ''}>
              <input
                type="radio"
                name="paid-by"
                value={m.id}
                checked={paidBy === m.id}
                onChange={() => setPaidBy(m.id)}
              />
              <Avatar members={members} id={m.id} />
              {m.name}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{t('splitBetween')}</legend>
        <div className="segmented" role="radiogroup" aria-label={t('splitMode')}>
          {(['equal', 'shares', 'exact'] as const).map((m) => (
            <label key={m} className={mode === m ? 'active' : ''}>
              <input
                type="radio"
                name="split-mode"
                value={m}
                checked={mode === m}
                onChange={() => setMode(m)}
              />
              {t(`split.${m}`)}
            </label>
          ))}
        </div>
        <ul className="split-rows">
          {members.map((m) => (
            <li key={m.id}>
              {mode === 'equal' ? (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={included.has(m.id)}
                    onChange={() => toggle(m.id)}
                  />
                  <Avatar members={members} id={m.id} />
                  {m.name}
                </label>
              ) : (
                <label className="check">
                  <Avatar members={members} id={m.id} />
                  <span className="member">{m.name}</span>
                  <input
                    aria-label={`${m.name} ${mode === 'shares' ? t('split.shares') : t('amount')}`}
                    inputMode={mode === 'shares' ? 'numeric' : 'decimal'}
                    className="small"
                    placeholder={mode === 'shares' ? '0' : '0,00'}
                    value={mode === 'shares' ? shares[m.id] : exact[m.id]}
                    onChange={(e) =>
                      mode === 'shares'
                        ? setShares({ ...shares, [m.id]: e.target.value })
                        : setExact({ ...exact, [m.id]: e.target.value })
                    }
                  />
                </label>
              )}
              <span className="muted money">
                {preview?.get(m.id) ? fmt(preview.get(m.id)!) : ''}
              </span>
            </li>
          ))}
        </ul>
        {exactRemaining !== null && exactRemaining !== 0 && (
          <p className="muted">{t('remaining', { amount: fmt(exactRemaining) })}</p>
        )}
      </fieldset>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="buttons">
        <button type="submit" disabled={busy}>
          {t('save')}
        </button>
        {onCancel && (
          <button type="button" className="secondary" onClick={onCancel}>
            {t('cancel')}
          </button>
        )}
        {onDelete && (
          <button type="button" className="link danger" onClick={onDelete}>
            <Trash2 size={18} aria-hidden="true" />
            {t('delete')}
          </button>
        )}
      </div>
    </form>
  );
}
