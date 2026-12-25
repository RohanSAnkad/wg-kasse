import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Download, Plus, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { api, type Expense, type Transfer, type User } from '../api';
import { memberColor } from '../colors';
import { ExpenseForm, type ExpenseInput } from '../components/ExpenseForm';
import { BalancesCard } from '../components/BalancesCard';
import { CategoryIcon } from '../components/CategoryIcon';
import { ChoresCard } from '../components/ChoresCard';
import { House } from '../components/House';
import { MonthCard } from '../components/MonthCard';
import { Sheet } from '../components/Sheet';
import { useLiveUpdates } from '../live';
import { isNetworkError, outbox, usePendingExpenses } from '../outbox';
import { Money } from '../components/Money';
import { intlLocale, useI18n } from '../i18n';

export function WgPage({ me }: { me: User }) {
  const { wgId = '' } = useParams();
  const { t, locale } = useI18n();
  const queryClient = useQueryClient();
  const [inviteNote, setInviteNote] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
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
    // Not awaited: offline, the refetch only settles once the connection is back.
    onSuccess: () => void refresh(),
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
  // Edits and deletes are not queued, so offline they should fail visibly instead of pausing.
  const update = useMutation({
    networkMode: 'always',
    mutationFn: ({ id, expense }: { id: string; expense: ExpenseInput }) =>
      api.updateExpense(wgId, id, expense),
    onSuccess: async () => {
      setEditing(null);
      await refresh();
    },
  });
  const remove = useMutation({
    networkMode: 'always',
    mutationFn: (id: string) => api.deleteExpense(wgId, id),
    onSuccess: async () => {
      setEditing(null);
      await refresh();
    },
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
    timeZone: 'UTC',
  });

  const monthFormat = new Intl.DateTimeFormat(intlLocale[locale], {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const months = groupByMonth(expenses.data?.expenses ?? []);

  const balanceOf = (id: string) =>
    balances.data?.balances.find((b) => b.userId === id)?.balanceCents ?? 0;
  const mine = balanceOf(me.id);
  const residents = members.map((m) => ({
    id: m.id,
    name: m.name,
    color: memberColor(members, m.id),
    lit: balanceOf(m.id) >= 0,
  }));

  return (
    <>
      <header className="hero wg-hero">
        <div className="hero-inner">
          <div className="hero-text">
            <h1>
              {wg.data.wg.name}{' '}
              <span className={`status ${live ? 'on' : ''}`}>
                {live ? t('live') : t('offline')}
              </span>
            </h1>
            <p className="hero-members">
              {t('members')}: {members.map((m) => m.name).join(', ')}
            </p>
            {balances.data && (
              <p className="my-balance">
                {mine === 0 ? (
                  <strong>{t('youAreEven')}</strong>
                ) : (
                  <>
                    <span>{mine > 0 ? t('youGetBack') : t('youOwe')}</span>
                    <strong>
                      <Money cents={mine} />
                    </strong>
                  </>
                )}
              </p>
            )}
            <div className="hero-actions">
              <button type="button" className="sun add-button" onClick={() => setAdding(true)}>
                <Plus size={22} aria-hidden="true" />
                {t('addExpense')}
              </button>
              <button type="button" className="ghost" onClick={() => invite.mutate()}>
                <UserPlus size={20} aria-hidden="true" />
                {t('invite')}
              </button>
            </div>
            {inviteNote && (
              <p className="note" role="status">
                {inviteNote} · {t('inviteValid')}
              </p>
            )}
          </div>
          <div className="hero-scene">
            <House residents={residents} street />
          </div>
        </div>
        <p className="hero-hint">
          {residents.every((r) => r.lit) ? t('allLightsOn') : t('windowHint')}
        </p>
      </header>

      <main className="wg-grid">
        <div className="column main-column">
          {balances.data && (
            <BalancesCard
              data={balances.data}
              members={members}
              meId={me.id}
              settling={settle.isPending}
              onSettle={(transfer) => settle.mutate(transfer)}
            />
          )}

          <section className="card expenses-card">
            <div className="section-head">
              <h2>{t('expenses')}</h2>
              <a className="button-link" href={api.expensesCsvUrl(wgId)} download>
                <Download size={18} aria-hidden="true" />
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
            <div className="expenses">
              {pending.length > 0 && (
                <ul>
                  {pending.map(({ expense: e }) => (
                    <li key={e.id} className="expense pending">
                      <CategoryIcon category={e.category} />
                      <span className="who">
                        <strong>{e.description}</strong>
                        <span className="muted">{t('waitingToSync')}</span>
                      </span>
                      <Money cents={e.amountCents} />
                    </li>
                  ))}
                </ul>
              )}
              {months.map(([month, items]) => (
                <section key={month}>
                  <h3>{monthFormat.format(new Date(`${month}-01`))}</h3>
                  <ul>
                    {items.map((e) => (
                      <li key={e.id}>
                        <button
                          type="button"
                          className="expense"
                          title={t('editExpense')}
                          onClick={() => setEditing(e)}
                        >
                          <CategoryIcon category={e.category} />
                          <span className="who">
                            <strong>{e.description}</strong>
                            <span className="muted">
                              {dateFormat.format(new Date(e.spentOn))} ·{' '}
                              {t('paidByLine', { name: nameOf(e.paidBy) })}
                            </span>
                          </span>
                          <Money cents={e.amountCents} />
                          <ChevronRight size={18} aria-hidden="true" className="chevron" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </section>
        </div>

        <div className="column side-column">
          <ChoresCard wgId={wgId} members={members} meId={me.id} />
          <MonthCard expenses={expenses.data?.expenses ?? []} />
        </div>
      </main>

      {adding && (
        <Sheet label={t('addExpense')} onClose={() => setAdding(false)}>
          <ExpenseForm
            members={members}
            meId={me.id}
            onSubmit={async (expense) => {
              await add.mutateAsync(expense);
              setAdding(false);
            }}
          />
        </Sheet>
      )}
      {editing && (
        <Sheet label={t('editExpense')} onClose={() => setEditing(null)}>
          <ExpenseForm
            key={editing.id}
            members={members}
            meId={me.id}
            initial={editing}
            onSubmit={(expense) => update.mutateAsync({ id: editing.id, expense })}
            onCancel={() => setEditing(null)}
            onDelete={() => remove.mutate(editing.id)}
          />
          {remove.isError && (
            <p role="alert" className="error">
              {t('error.generic')}
            </p>
          )}
        </Sheet>
      )}
    </>
  );
}

/** Expenses arrive newest first, so months come out newest first too. */
function groupByMonth(expenses: Expense[]): [string, Expense[]][] {
  const months = new Map<string, Expense[]>();
  for (const expense of expenses) {
    const month = expense.spentOn.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), expense]);
  }
  return [...months];
}
