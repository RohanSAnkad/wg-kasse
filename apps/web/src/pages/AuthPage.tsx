import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { useI18n, type MessageKey } from '../i18n';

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
      <h1>{t('appName')}</h1>
      <p className="muted">{t('tagline')}</p>
      <form className="card form" onSubmit={submit}>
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
