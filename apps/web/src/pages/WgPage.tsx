import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { api, type Expense, type Transfer, type User } from '../api';
import { ExpenseForm, type ExpenseInput } from '../components/ExpenseForm';
import { BalancesCard } from '../components/BalancesCard';
import { ChoresCard } from '../components/ChoresCard';
import { useLiveUpdates } from '../live';
import { isNetworkError, outbox, usePendingExpenses } from '../outbox';
import { Money } from '../components/Money';
import { intlLocale, useI18n } from '../i18n';

export function WgPage({ me }: { me: User }) {
  const { wgId = '' } = useParams();
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const [inviteNote, setInviteNote] = useState<string | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);

  const live = useLiveUpdates(wgId);
  const wg = useQuery({ queryKey: ['wg', wgId], queryFn: () => api.wg(wgId) });
  const expenses = useQuery({ queryKey: ['expenses', wgId], queryFn: () => api.expenses(wgId) });
  const balances = useQuery({ queryKey: ['balances', wgId], queryFn: () => api.balances(wgId) });

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expenses', wgId] }),
      queryClient.invalidateQueries({ queryKey: ['balances', wgId] }),
    ]);

  const pending = usePendingExpenses(wgId);
  const [rejectedCount, setRejectedCount] = useState(0);

  // New expenses get their id here, so a retry after a dropped connection is idempotent.
  const add = useMutation({
    networkMode: 'always',
    mutationFn: async (input: ExpenseInput) => {
      const expense = { ...input, id: crypto.randomUUID() };
      try {
        return await api.addExpense(wgId, expense);
      } catch (error) {
        if (!isNetworkError(error)) throw error;
        outbox.add({ wgId, expense, queuedAt: new Date().toISOString() });
        return null;
      }
    },
    onSuccess: refresh,
  });

  const flush = useCallback(async () => {
    if (outbox.forWg(wgId).length === 0) return;
    const { sent, rejected } = await outbox.flush((entry) =>
      api.addExpense(entry.wgId, entry.expense),
    );
    if (rejected.length > 0) setRejectedCount((n) => n + rejected.length);
    if (sent > 0) await refresh();
  }, [wgId]);

  useEffect(() => {
    void flush();
    const onOnline = () => void flush();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flush]);
  useEffect(() => {
    if (live) void flush();
  }, [live, flush]);
  const update = useMutation({
    mutationFn: ({ id, expense }: { id: string; expense: ExpenseInput }) =>
      api.updateExpense(wgId, id, expense),
    onSuccess: async () => {
      setEditing(null);
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteExpense(wgId, id),
    onSuccess: refresh,
  });
  const settle = useMutation({
    mutationFn: (transfer: Transfer) => api.settle(wgId, transfer),
    onSuccess: refresh,
  });
  const invite = useMutation({
    mutationFn: () => api.createInvite(wgId),
    onSuccess: async ({ code }) => {
      const link = `${window.location.origin}/join/${code}`;
      try {
        await navigator.clipboard.writeText(link);
        setInviteNote(`${t('inviteCopied')}: ${link}`);
      } catch {
        setInviteNote(link);
      }
    },
  });

  if (!wg.data) return null;
  const members = wg.data.members;
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? '?';
  const dateFormat = new Intl.DateTimeFormat(intlLocale[locale], {
    day: 'numeric',
    month: 'short',
  });

  return (
    <main>
      <header className="wg-header">
        <h1>
          {wg.data.wg.name}{' '}
          <span className={`status ${live ? 'on' : ''}`} title={live ? t('live') : t('offline')}>
            {live ? t('live') : t('offline')}
          </span>
        </h1>
        <p className="muted">
          {t('members')}: {members.map((m) => m.name).join(', ')}
        </p>
        <button type="button" className="secondary" onClick={() => invite.mutate()}>
          {t('invite')}
        </button>
        {inviteNote && (
          <p className="note">
            {inviteNote} · {t('inviteValid')}
          </p>
        )}
      </header>

      <div className="grid">
        {balances.data && (
          <BalancesCard
            data={balances.data}
            members={members}
            meId={me.id}
            settling={settle.isPending}
            onSettle={(transfer) => settle.mutate(transfer)}
          />
        )}
        {editing ? (
          <ExpenseForm
            key={editing.id}
            members={members}
            meId={me.id}
            initial={editing}
            onSubmit={(expense) => update.mutateAsync({ id: editing.id, expense })}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <ExpenseForm members={members} meId={me.id} onSubmit={(e) => add.mutateAsync(e)} />
        )}
      </div>

      <ChoresCard wgId={wgId} members={members} meId={me.id} />

      <section className="card">
        <div className="section-head">
          <h2>{t('expenses')}</h2>
          <a className="button-link" href={api.expensesCsvUrl(wgId)} download>
            {t('exportCsv')}
          </a>
        </div>
        {expenses.data?.expenses.length === 0 && pending.length === 0 && (
          <p className="muted">{t('noExpenses')}</p>
        )}
        {rejectedCount > 0 && (
          <p role="alert" className="error">
            {t('syncRejected', { count: String(rejectedCount) })}
          </p>
        )}
        <ul className="expenses">
          {pending.map(({ expense: e }) => (
            <li key={e.id} className="pending">
              <div>
                <strong>{e.description}</strong>
                <span className="muted"> · {t('waitingToSync')}</span>
              </div>
              <div className="actions">
                <Money cents={e.amountCents} />
              </div>
            </li>
          ))}
          {expenses.data?.expenses.map((e) => (
            <li key={e.id}>
              <div>
                <strong>{e.description}</strong>
                <span className="muted">
                  {' '}
                  · {t(`category.${e.category}`)} · {dateFormat.format(new Date(e.spentOn))} ·{' '}
                  {t('paidByLine', { name: nameOf(e.paidBy) })}
                </span>
              </div>
              <div className="actions">
                <Money cents={e.amountCents} />
                <button type="button" className="link" onClick={() => setEditing(e)}>
                  {t('edit')}
                </button>
                <button type="button" className="link danger" onClick={() => remove.mutate(e.id)}>
                  {t('delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
