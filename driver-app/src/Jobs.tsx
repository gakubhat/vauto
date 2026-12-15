import { useEffect, useState } from 'react';
import { getJob, type Job, type JobDetail } from './api';
import { t, type Lang } from './i18n';

function minutesLeft(closesAt: string | null): number | null {
  if (!closesAt) return null;
  return Math.max(0, Math.round((new Date(closesAt).getTime() - Date.now()) / 60_000));
}

function JobView({ id, lang, onBack }: { id: string; lang: Lang; onBack: () => void }) {
  const [job, setJob] = useState<JobDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getJob(id)
      .then(setJob)
      .catch((e) => setError((e as Error).message));
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!job) return <p className="muted">{t('loading', lang)}</p>;

  const left = minutesLeft(job.quote_window_closes_at);
  return (
    <div className="job-detail">
      <button className="link" onClick={onBack}>
        ← {t('back', lang)}
      </button>
      <h2>{job.pickup_text ?? job.town ?? `#${job.trip_number}`}</h2>
      <dl>
        <dt>{t('pickup', lang)}</dt>
        <dd>{job.pickup_text ?? `${job.pickup_lat}, ${job.pickup_lng}`}</dd>
        <dt>{t('drop', lang)}</dt>
        <dd>{job.drop_text ?? '—'}</dd>
        <dt>{t('town', lang)}</dt>
        <dd>{job.town ?? '—'}</dd>
        {job.distance_km !== null && (
          <>
            <dt>Distance</dt>
            <dd>{t('kmAway', lang).replace('{n}', job.distance_km.toFixed(1))}</dd>
          </>
        )}
        {left !== null && (
          <>
            <dt>Time</dt>
            <dd>{t('timeLeft', lang).replace('{n}', String(left))}</dd>
          </>
        )}
        {job.my_quote_paise !== null && (
          <>
            <dt>{t('yourQuote', lang)}</dt>
            <dd>₹{Math.round(job.my_quote_paise / 100)}</dd>
          </>
        )}
      </dl>
      {/* Quoting still runs in the bot in v1, so the app hands over instead of
          keeping a second copy of the state machine. */}
      <a className="primary" href="https://wa.me/" target="_blank" rel="noreferrer">
        {t('continueWhatsApp', lang)}
      </a>
    </div>
  );
}

export function Jobs({
  jobs,
  lang,
  openId,
  onOpen,
  onBack,
}: {
  jobs: Job[] | null;
  lang: Lang;
  openId: string | null;
  onOpen: (id: string) => void;
  onBack: () => void;
}) {
  if (openId) return <JobView id={openId} lang={lang} onBack={onBack} />;
  if (!jobs) return <p className="muted">{t('loading', lang)}</p>;
  if (!jobs.length) return <p className="muted">{t('noJobs', lang)}</p>;

  return (
    <div className="jobs">
      {jobs.map((job) => {
        const left = minutesLeft(job.quote_window_closes_at);
        return (
          <button key={job.id} className="job" onClick={() => onOpen(job.id)}>
            <div className="job-top">
              <span className="job-place">{job.pickup_text ?? job.town ?? 'Pickup'}</span>
              {job.distance_km !== null && (
                <span className="badge">
                  {t('kmAway', lang).replace('{n}', job.distance_km.toFixed(1))}
                </span>
              )}
            </div>
            {job.drop_text && (
              <div className="job-sub">
                {t('drop', lang)}: {job.drop_text}
              </div>
            )}
            {left !== null && (
              <div className="job-sub">{t('timeLeft', lang).replace('{n}', String(left))}</div>
            )}
          </button>
        );
      })}
    </div>
  );
}
