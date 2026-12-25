import { useQueryClient } from '@tanstack/react-query';
import { LogOut, WifiOff } from 'lucide-react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router';
import { api } from './api';
import { House } from './components/House';
import { useI18n } from './i18n';
import { AuthPage } from './pages/AuthPage';
import { JoinPage } from './pages/JoinPage';
import { WgListPage } from './pages/WgListPage';
import { WgPage } from './pages/WgPage';
import { useOnline } from './online';
import { outbox } from './outbox';
import { useMe } from './session';

function LanguageSwitch() {
  const { locale, setLocale, t } = useI18n();
  const me = useMe();
  const queryClient = useQueryClient();
  const change = (next: 'en' | 'de') => {
    setLocale(next);
    if (me.data) {
      // Update the cached user too, or the old locale would be restored on the next load.
      queryClient.setQueryData(['me'], { ...me.data, locale: next });
      void api.updateMe({ locale: next });
    }
  };
  return (
    <label className="lang">
      <span className="sr-only">{t('language')}</span>
      <select value={locale} onChange={(e) => change(e.target.value as 'en' | 'de')}>
        <option value="en">English</option>
        <option value="de">Deutsch</option>
      </select>
    </label>
  );
}

export function App() {
  const { t } = useI18n();
  const me = useMe();
  const queryClient = useQueryClient();
  const location = useLocation();
  const online = useOnline();

  if (me.isPending) {
    return (
      <div className="splash" role="status">
        <House residents={[]} />
        <span className="sr-only">{t('loading')}</span>
      </div>
    );
  }

  const logout = async () => {
    await api.logout();
    outbox.clear();
    queryClient.clear();
    queryClient.setQueryData(['me'], null);
  };

  return (
    <>
      <nav className="top">
        <Link to="/" className="brand">
          <img src="/icon.svg" alt="" width="32" height="32" />
          {t('appName')}
        </Link>
        <div>
          <LanguageSwitch />
          {me.data && (
            <button type="button" className="icon-button" onClick={logout} title={t('logout')}>
              <LogOut size={20} aria-hidden="true" />
              <span className="sr-only">{t('logout')}</span>
            </button>
          )}
        </div>
      </nav>
      {!online && (
        <div className="offline-banner">
          <WifiOff size={18} aria-hidden="true" />
          <span>{t('youAreOffline')}</span>
        </div>
      )}
      {!me.data ? (
        <AuthPage key={location.pathname} />
      ) : (
        <Routes>
          <Route path="/" element={<WgListPage />} />
          <Route path="/wg/:wgId" element={<WgPage me={me.data} />} />
          <Route path="/join/:code" element={<JoinPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </>
  );
}
