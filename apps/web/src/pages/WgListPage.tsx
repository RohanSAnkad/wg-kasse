import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api';
import { House } from '../components/House';
import { useI18n } from '../i18n';

const facades = ['#ff9ec7', '#7fe0b5', '#ffd23f', '#ff9a5c', '#c3a6ff'];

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
        {data?.wgs.map((wg, i) => (
          <li key={wg.id}>
            <Link to={`/wg/${wg.id}`} className="wg-tile">
              <span className="wg-tile-sky">
                <House residents={[]} facade={facades[i % facades.length]} />
              </span>
              <span className="wg-tile-name">
                {wg.name}
                <ArrowRight size={22} aria-hidden="true" />
              </span>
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
          <Plus size={20} aria-hidden="true" />
          {t('create')}
        </button>
      </form>
    </main>
  );
}
