import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { House } from '../components/House';
import { useI18n, type MessageKey } from '../i18n';

const neighbours = [
  { id: '1', name: 'M', color: '#ff9ec7', lit: true },
  { id: '2', name: 'J', color: '#ff9a5c', lit: true },
  { id: '3', name: 'A', color: '#8cc4ff', lit: false },
  { id: '4', name: 'T', color: '#7fe0b5', lit: true },
  { id: '5', name: 'L', color: '#c3a6ff', lit: true },
];

export function AuthPage() {
  const { t, locale, setLocale } = useI18n();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      mode === 'login'
        ? api.login({ email, password })
        : api.register({ email, password, name, locale }),
    onSuccess: ({ user }) => {
      setLocale(user.locale);
      queryClient.setQueryData(['me'], user);
    },
  });

  const errorKey = (): MessageKey => {
    const code = mutation.error instanceof ApiError ? mutation.error.code : '';
    return code === 'invalid_credentials' || code === 'conflict'
      ? `error.${code}`
      : 'error.generic';
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  return (
    <main className="auth">
      <div className="auth-scene">
        <h1>{t('tagline')}</h1>
        <House residents={neighbours} street />
      </div>
      <form className="form" onSubmit={submit}>
        <h2>{mode === 'login' ? t('login') : t('register')}</h2>
        {mode === 'register' && (
          <label>
            {t('name')}
            <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label>
          {t('email')}
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          {t('password')}
          <input
            type="password"
            required
            minLength={10}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {mode === 'register' && <small className="muted">{t('passwordHint')}</small>}
        </label>
        {mutation.isError && (
          <p role="alert" className="error">
            {t(errorKey())}
          </p>
        )}
        <button type="submit" disabled={mutation.isPending}>
          {mode === 'login' ? t('login') : t('register')}
        </button>
        <button
          type="button"
          className="link"
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
        >
          {mode === 'login' ? t('noAccount') : t('haveAccount')}
        </button>
      </form>
    </main>
  );
}
