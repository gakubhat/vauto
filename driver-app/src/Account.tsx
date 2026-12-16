import { useEffect, useState } from 'react';
import { getStats, type DriverMe, type DriverStats } from './api';
import { t, type Lang } from './i18n';

const rupees = (paise: number): string => `₹${Math.round(paise / 100).toLocaleString('en-IN')}`;

/**
 * The retention screen: what the driver got out of the platform this week,
 * their standing, and the office one tap away.
 */
export function Account({
  driver,
  lang,
  onLang,
  onWaitingSpot,
  onLogout,
}: {
  driver: DriverMe;
  lang: Lang;
  onLang: (lang: Lang) => void;
  onWaitingSpot: () => void;
  onLogout: () => void;
}) {
  const [stats, setStats] = useState<DriverStats | null>(null);

  useEffect(() => {
    void getStats()
      .then(setStats)
      .catch(() => setStats(null));
  }, []);

  const subscribed =
    stats?.subscription_until && new Date(stats.subscription_until).getTime() > Date.now();
  const until = stats?.subscription_until
    ? new Date(stats.subscription_until).toLocaleDateString()
    : '';

  return (
    <div className="account">
      <h1>{driver.name ?? driver.phone}</h1>
      <p className="muted">{driver.phone}</p>

      {stats && (
        <>
          <div className="periods">
            <div className="week">
              <div className="week-title">{t('thisWeek', lang)}</div>
              <div className="week-n">{rupees(stats.earned_this_week_paise)}</div>
              <div className="week-sub">
                {stats.jobs_this_week} {t('trips', lang)}
              </div>
            </div>
            <div className="week">
              <div className="week-title">{t('thisMonth', lang)}</div>
              <div className="week-n">{rupees(stats.earned_this_month_paise)}</div>
              <div className="week-sub">
                {stats.jobs_this_month} {t('trips', lang)}
              </div>
            </div>
          </div>

          <div className="stats">
            <div className="stat">
              <div className="n">{stats.jobs_completed}</div>
              <div className="l">{t('tripsDone', lang)}</div>
            </div>
            <div className="stat">
              <div className="n">{rupees(stats.earned_paise)}</div>
              <div className="l">{t('earned', lang)}</div>
            </div>
            <div className="stat">
              <div className="n">
                {stats.rating_count ? `★ ${stats.rating_avg.toFixed(1)}` : '★ –'}
              </div>
              <div className="l">
                {stats.rating_count
                  ? `${t('rating', lang)} · ${stats.rating_count}`
                  : t('noRatingYet', lang)}
              </div>
            </div>
          </div>

          <p className={subscribed ? 'muted' : 'error'}>
            {subscribed
              ? t('activeUntil', lang).replace('{date}', until)
              : t('lapsed', lang)}
          </p>

          {stats.helpline && (
            <a
              className="primary"
              href={`tel:${stats.helpline.replace(/[^\d+]/g, '')}`}
            >
              {t('callHelpline', lang)} · {stats.helpline}
            </a>
          )}
        </>
      )}

      <button className="primary" onClick={onWaitingSpot}>
        {t('changeSpot', lang)}
        {driver.base_text ? ` · ${driver.base_text}` : ''}
      </button>

      <label className="lang-row">
        <span className="muted">{t('language', lang)}</span>
        <select value={lang} onChange={(e) => onLang(e.target.value as Lang)}>
          <option value="kn">ಕನ್ನಡ</option>
          <option value="en">English</option>
        </select>
      </label>

      <button className="logout-link" onClick={onLogout}>
        {t('logout', lang)}
      </button>
    </div>
  );
}
