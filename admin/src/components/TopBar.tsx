export type Route = 'overview' | 'cards' | 'participants' | 'messages' | 'export';

export const ROUTES: { route: Route; hash: string; label: string }[] = [
  { route: 'overview', hash: '#/', label: "Vue d'ensemble" },
  { route: 'cards', hash: '#/cartes', label: 'Cartes' },
  { route: 'participants', hash: '#/participants', label: 'Participants' },
  { route: 'messages', hash: '#/messages', label: 'Messages' },
  { route: 'export', hash: '#/export', label: 'Export' },
];

export function routeFromHash(hash: string): Route {
  return ROUTES.find((r) => r.hash === hash && r.hash !== '#/')?.route ?? 'overview';
}

export function TopBar({ route, onSignOut }: { route: Route; onSignOut: () => void }) {
  return (
    <header className="topbar">
      <div className="topbar-row">
        <div className="brand">
          <div className="brand-mark" />
          <span className="brand-name">Terrcatt</span>
          <span className="brand-sep">/</span>
          <span className="brand-sub">admin</span>
        </div>
        <div className="account">
          <button className="link-button" onClick={onSignOut}>
            Se déconnecter
          </button>
        </div>
      </div>
      <nav className="tabs">
        {ROUTES.map((r) => (
          <a key={r.route} href={r.hash} className={`tab${r.route === route ? ' active' : ''}`}>
            {r.label}
          </a>
        ))}
      </nav>
    </header>
  );
}
