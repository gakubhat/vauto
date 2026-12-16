import { useCallback, useEffect, useRef, useState } from 'react';
import logo from '../vauto_logo.svg';
import { getJobs, getMe, logout, type DriverMe, type Job } from './api';
import { detectLang, t, type Lang } from './i18n';
import { Account } from './Account';
import { InstallHint } from './InstallHint';
import { Jobs } from './Jobs';
import { JobsMap } from './JobsMap';
import { Login } from './Login';
import { WaitingSpot } from './WaitingSpot';

/** Line icons, drawn inline: no icon font, no extra request. */
function TabIcon({ name }: { name: Tab }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (name === 'jobs') {
    return (
      <svg {...common}>
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <path d="M3 12h18" />
      </svg>
    );
  }
  if (name === 'map') {
    return (
      <svg {...common}>
        <path d="M12 21s-7-6.1-7-11a7 7 0 1 1 14 0c0 4.9-7 11-7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
    </svg>
  );
}

type Tab = 'jobs' | 'map' | 'account';

const JOB_REFRESH_MS = 30_000;

export function App() {
  // Before sign-in only the browser's language is known; once signed in the
  // driver's WhatsApp preference wins, and a manual choice overrides both.
  const [detected] = useState<Lang>(detectLang);
  const [chosen, setChosen] = useState<Lang | null>(null);
  // undefined = still checking, null = signed out.
  const [driver, setDriver] = useState<DriverMe | null | undefined>(undefined);
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [tab, setTab] = useState<Tab>('jobs');
  // The waiting-spot picker opens inside the Account tab, like a detail page.
  const [spotOpen, setSpotOpen] = useState(false);
  // Shared between the Jobs list and the map, so a pin opens the same detail.
  // `from` remembers the tab it was opened on, so Back returns there.
  const [openJob, setOpenJob] = useState<{ id: string; from: Tab } | null>(null);
  const openRef = useRef(openJob);
  openRef.current = openJob;

  // A detail is a history entry, so the phone's back gesture closes it and
  // lands on the tab it came from - instead of leaving the app.
  useEffect(() => {
    const onPop = () => {
      const current = openRef.current;
      if (!current) return;
      setTab(current.from);
      setOpenJob(null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openJobFrom = (id: string, from: Tab) => {
    history.pushState({ job: id }, '');
    setOpenJob({ id, from });
    setTab('jobs');
  };

  const refresh = useCallback(() => {
    void getMe()
      .then(setDriver)
      .catch(() => setDriver(null));
  }, []);

  useEffect(refresh, [refresh]);

  const loadJobs = useCallback(() => {
    void getJobs()
      .then(setJobs)
      .catch(() => setJobs([]));
  }, []);

  useEffect(() => {
    if (!driver) return;
    loadJobs();
    const timer = setInterval(loadJobs, JOB_REFRESH_MS);
    return () => clearInterval(timer);
  }, [driver, loadJobs]);

  const lang: Lang =
    chosen ?? (driver ? (driver.preferred_language === 'english' ? 'en' : 'kn') : detected);

  if (driver === undefined) {
    return (
      <main className="screen">
        <p className="center">{t('loading', lang)}</p>
      </main>
    );
  }

  if (driver === null) {
    return (
      <main className="screen">
        <header className="brand">
          <img className="brand-mark" src={logo} alt="" />
          <span className="brand-name">VAuto</span>
        </header>
        <InstallHint lang={lang} />
        <Login lang={lang} onSignedIn={refresh} />
      </main>
    );
  }

  return (
    <main className="screen">
      <header className="brand">
        <img className="brand-mark" src={logo} alt="" />
        <div>
          <div className="brand-name">VAuto</div>
          <div className="brand-sub">{driver.name ?? driver.phone}</div>
        </div>
      </header>
      <InstallHint lang={lang} />

      <section className="body">
        {tab === 'jobs' && (
          <Jobs
            lang={lang}
            jobs={jobs}
            openId={openJob?.id ?? null}
            onOpen={(id) => openJobFrom(id, 'jobs')}
            onBack={() => history.back()}
          />
        )}
        {tab === 'map' && (
          <JobsMap
            driver={driver}
            jobs={jobs ?? []}
            lang={lang}
            onOpen={(id) => openJobFrom(id, 'map')}
          />
        )}
        {tab === 'account' && spotOpen && (
          <WaitingSpot
            lang={lang}
            onBack={() => setSpotOpen(false)}
            onSaved={refresh}
          />
        )}
        {tab === 'account' && !spotOpen && (
          <Account
            driver={driver}
            lang={lang}
            onLang={setChosen}
            onWaitingSpot={() => setSpotOpen(true)}
            onLogout={() => {
              void logout().finally(() => {
                setJobs(null);
                refresh();
              });
            }}
          />
        )}
      </section>

      <nav className="tabs" aria-label="Main">
        {(['jobs', 'map', 'account'] as Tab[]).map((key) => (
          <button
            key={key}
            className={`tab${tab === key ? ' active' : ''}`}
            aria-current={tab === key ? 'page' : undefined}
            onClick={() => {
              // Leaving a detail by tab drops it; Back afterwards is a no-op.
              setOpenJob(null);
              setSpotOpen(false);
              setTab(key);
            }}
          >
            <TabIcon name={key} />
            <span>{t(key, lang)}</span>
          </button>
        ))}
      </nav>
    </main>
  );
}
