import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

export function Layout() {
  const [q, setQ] = useState('');
  const [more, setMore] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  // The town scope lives in the URL. Every sidebar link carries it forward, so
  // choosing a town once applies to every page you move to - and changing it on
  // a page updates the sidebar at once, because this reads the same param.
  const [params] = useSearchParams();
  const area = params.get('area') ?? '';
  const withArea = (path: string): string => (area ? `${path}?area=${encodeURIComponent(area)}` : path);

  // The "More" tray is a phone-only menu; a navigation closes it.
  useEffect(() => setMore(false), [location.pathname]);

  function find(e: React.FormEvent) {
    e.preventDefault();
    const phone = q.trim();
    if (phone) navigate(`/recover/${encodeURIComponent(phone)}`);
  }

  return (
    <div className="layout">
      <nav className={`sidebar${more ? ' nav-open' : ''}`} aria-label="Main">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">V</span>
          <div>
            <div className="brand-name">VAuto</div>
            <div className="brand-sub">Office console</div>
          </div>
        </div>
        <NavLink to={withArea('/')}>Dashboard</NavLink>
        <NavLink to={withArea('/drivers')}>Drivers</NavLink>
        <NavLink className="secondary" to={withArea('/riders')}>Riders</NavLink>
        <NavLink to={withArea('/trips')}>Trips</NavLink>
        <NavLink className="secondary" to={withArea('/cities')}>Towns</NavLink>
        <NavLink to={withArea('/help')}>Help</NavLink>
        <NavLink className="secondary" to={withArea('/sessions')}>Sessions</NavLink>
        <NavLink className="secondary" to={withArea('/analytics')}>Analytics</NavLink>
        <NavLink className="secondary" to={withArea('/settings')}>Settings</NavLink>
        <button
          className="nav-more"
          aria-expanded={more}
          onClick={() => setMore((v) => !v)}
        >
          {more ? 'Less' : 'More'}
        </button>
        <button
          className="logout"
          onClick={() => {
            sessionStorage.removeItem('token');
            window.location.reload();
          }}
        >
          Logout
        </button>
      </nav>
      <main className="content">
        {/* The office usually arrives holding a phone number from a call. */}
        <div className="topbar">
          <form onSubmit={find}>
            <input
              placeholder="Find a person by phone…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Find a person by phone"
            />
            <button type="submit">Find</button>
          </form>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
