import { useEffect, useState } from 'react';
import { Filters, isAdmin, setPassword } from './api';
import { DownloadIcon, PeriodSelect, RoleSelect } from './components/Filters';
import { ROUTES, Route, TopBar, routeFromHash } from './components/TopBar';
import { Cards } from './pages/Cards';
import { Export } from './pages/Export';
import { Login } from './pages/Login';
import { Messages } from './pages/Messages';
import { Overview } from './pages/Overview';
import { Participants } from './pages/Participants';
import { Loading } from './pages/shared';
import { rememberPassword, storedPassword } from './supabase';

const TITLES: Record<Route, string> = {
  overview: "Vue d'ensemble",
  cards: 'Cartes',
  participants: 'Participants',
  messages: 'Messages',
  export: 'Exporter les données',
};

export function App() {
  // 'checking' while a remembered password is verified on load.
  const [state, setState] = useState<'checking' | 'login' | 'ok'>(() => (storedPassword() ? 'checking' : 'login'));

  const tryPassword = async (password: string): Promise<'ok' | 'wrong' | 'error'> => {
    setPassword(password);
    try {
      if (await isAdmin()) {
        rememberPassword(password);
        setState('ok');
        return 'ok';
      }
      setPassword(null);
      return 'wrong';
    } catch {
      setPassword(null);
      return 'error';
    }
  };

  useEffect(() => {
    const saved = storedPassword();
    if (!saved) return;
    tryPassword(saved).then((r) => {
      // A changed password signs everyone out; a network error keeps it for next time.
      if (r === 'wrong') rememberPassword(null);
      if (r !== 'ok') setState('login');
    });
  }, []);

  const signOut = () => {
    setPassword(null);
    rememberPassword(null);
    setState('login');
  };

  if (state === 'checking') return <Loading />;
  if (state === 'login') return <Login onSubmit={tryPassword} />;
  return <Dashboard onSignOut={signOut} />;
}

function Dashboard({ onSignOut }: { onSignOut: () => void }) {
  const [route, setRoute] = useState<Route>(routeFromHash(window.location.hash));
  const [filters, setFilters] = useState<Filters>({ period: '30d', role: null });

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.title = `${TITLES[route]} · Terrcatt admin`;
  }, [route]);

  const exportHash = ROUTES.find((r) => r.route === 'export')!.hash;

  return (
    <>
      <TopBar route={route} onSignOut={onSignOut} />
      <main className={`page${route === 'export' ? ' narrow' : ''}`}>
        <div className="title-row">
          <h1>{TITLES[route]}</h1>
          {route !== 'export' && (
            <div className="toolbar">
              <PeriodSelect value={filters.period} onChange={(period) => setFilters({ ...filters, period })} />
              {route !== 'messages' && (
                <RoleSelect value={filters.role} onChange={(role) => setFilters({ ...filters, role })} />
              )}
              <a className="button" href={exportHash}>
                <DownloadIcon />
                Exporter
              </a>
            </div>
          )}
        </div>
        {route === 'overview' && <Overview filters={filters} />}
        {route === 'cards' && <Cards filters={filters} />}
        {route === 'participants' && <Participants filters={filters} />}
        {route === 'messages' && <Messages filters={filters} />}
        {route === 'export' && <Export initialPeriod={filters.period} initialRole={filters.role} />}
      </main>
    </>
  );
}
