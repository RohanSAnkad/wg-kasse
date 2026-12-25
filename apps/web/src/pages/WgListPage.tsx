import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api';
import { useI18n } from '../i18n';

export function WgListPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const { data } = useQuery({ queryKey: ['wgs'], queryFn: api.wgs });

  const create = useMutation({
    mutationFn: () => api.createWg(name),
    onSuccess: ({ wg }) => {
      queryClient.invalidateQueries({ queryKey: ['wgs'] });
      navigate(`/wg/${wg.id}`);
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };

  return (
    <main>
      <h1>{t('myWgs')}</h1>
      {data && data.wgs.length === 0 && <p className="muted">{t('noWgs')}</p>}
      <ul className="wg-list">
        {data?.wgs.map((wg) => (
          <li key={wg.id}>
            <Link to={`/wg/${wg.id}`} className="card">
              {wg.name}
            </Link>
          </li>
        ))}
      </ul>
      <form className="card form inline" onSubmit={submit}>
        <label>
          {t('newWg')}
          <input
            required
            maxLength={80}
            placeholder={t('wgName')}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button type="submit" disabled={create.isPending}>
          {t('create')}
        </button>
      </form>
    </main>
  );
}
