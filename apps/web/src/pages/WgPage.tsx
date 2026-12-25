import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router';
import { api, type Expense, type Transfer, type User } from '../api';
import { AddExpenseForm } from '../components/AddExpenseForm';
import { BalancesCard } from '../components/BalancesCard';
import { Money } from '../components/Money';
import { intlLocale, useI18n } from '../i18n';

export function WgPage({ me }: { me: User }) {
  const { wgId = '' } = useParams();
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const [inviteNote, setInviteNote] = useState<string | null>(null);

  const wg = useQuery({ queryKey: ['wg', wgId], queryFn: () => api.wg(wgId) });
  const expenses = useQuery({ queryKey: ['expenses', wgId], queryFn: () => api.expenses(wgId) });
  const balances = useQuery({ queryKey: ['balances', wgId], queryFn: () => api.balances(wgId) });

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expenses', wgId] }),
      queryClient.invalidateQueries({ queryKey: ['balances', wgId] }),
    ]);

  const add = useMutation({
    mutationFn: (expense: Omit<Expense, 'id'>) => api.addExpense(wgId, expense),
    onSuccess: refresh,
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
        <h1>{wg.data.wg.name}</h1>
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
        <AddExpenseForm members={members} meId={me.id} onSubmit={(e) => add.mutateAsync(e)} />
      </div>

      <section className="card">
        <h2>{t('expenses')}</h2>
        {expenses.data?.expenses.length === 0 && <p className="muted">{t('noExpenses')}</p>}
        <ul className="expenses">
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
