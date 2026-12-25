import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, type Member } from '../api';
import { useI18n } from '../i18n';
import { Avatar } from './Avatar';

export function ChoresCard({
  wgId,
  members,
  meId,
}: {
  wgId: string;
  members: Member[];
  meId: string;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const { data } = useQuery({ queryKey: ['chores', wgId], queryFn: () => api.chores(wgId) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['chores', wgId] });
  const nameOf = (id: string) => {
    const n = members.find((m) => m.id === id)?.name ?? '?';
    return id === meId ? `${n} (${t('you')})` : n;
  };

  const add = useMutation({
    mutationFn: () => api.addChore(wgId, { name, rotation: members.map((m) => m.id) }),
    onSuccess: () => {
      setName('');
      return refresh();
    },
  });
  const toggle = useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) =>
      done ? api.unmarkChoreDone(wgId, id, data!.week) : api.markChoreDone(wgId, id, data!.week),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.removeChore(wgId, id),
    onSuccess: refresh,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate();
  };

  return (
    <section className="card">
      <h2>{t('chores')}</h2>
      {data?.chores.length === 0 && <p className="muted">{t('noChores')}</p>}
      <ul className="chores">
        {data?.chores.map((c) => (
          <li key={c.id} className={c.doneBy ? 'done' : ''}>
            <label className="check">
              <input
                type="checkbox"
                checked={c.doneBy !== null}
                disabled={toggle.isPending}
                onChange={() => toggle.mutate({ id: c.id, done: c.doneBy !== null })}
              />
              <Avatar members={members} id={c.assignee} />
              <span className="who">
                <strong>{c.name}</strong>
                <span>{nameOf(c.assignee)}</span>
                <small className="muted">
                  {c.doneBy
                    ? t('doneByName', { name: nameOf(c.doneBy) })
                    : `${t('next')}: ${c.upcoming.map(nameOf).join(' → ')}`}
                </small>
              </span>
            </label>
            <button type="button" className="icon-button" onClick={() => remove.mutate(c.id)}>
              <Trash2 size={18} aria-hidden="true" />
              <span className="sr-only">
                {t('remove')} {c.name}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <form className="form inline" onSubmit={submit}>
        <label>
          <span className="sr-only">{t('choreName')}</span>
          <input
            required
            maxLength={60}
            placeholder={t('choreName')}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button type="submit" className="secondary" disabled={add.isPending}>
          <Plus size={18} aria-hidden="true" />
          {t('addChore')}
        </button>
      </form>
    </section>
  );
}
