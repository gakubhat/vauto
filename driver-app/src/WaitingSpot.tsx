import { useEffect, useState } from 'react';
import { getPlaces, setWaitingSpot, type WaitingData } from './api';
import { t, type Lang } from './i18n';

/**
 * Where the driver waits, picked from the office's places - the same town /
 * area / place structure the rider sees, but a driver only ever picks his own
 * waiting spot (never a pickup or drop). The radius stays the office's.
 */
export function WaitingSpot({
  lang,
  onSaved,
  onBack,
}: {
  lang: Lang;
  onSaved: () => void;
  onBack: () => void;
}) {
  const [data, setData] = useState<WaitingData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void getPlaces()
      .then(setData)
      .catch((e) => setError((e as Error).message));
  }, []);

  const name = (p: { name: string; name_kn: string | null }): string =>
    lang === 'kn' ? (p.name_kn ?? p.name) : (p.name || (p.name_kn ?? ''));

  async function pick(id: string): Promise<void> {
    setBusy(id);
    setError(null);
    try {
      await setWaitingSpot(id);
      setSaved(true);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (error && !data) {
    return (
      <div className="account">
        <button className="link" onClick={onBack}>
          ← {t('back', lang)}
        </button>
        <p className="error">{error}</p>
      </div>
    );
  }
  if (!data) return <p className="muted">{t('loading', lang)}</p>;

  const townPlaces = data.places.filter((p) => !p.locality_id);
  const groups = [
    { id: null as string | null, name: t('townLevel', lang), places: townPlaces },
    ...data.localities.map((l) => ({
      id: l.id as string | null,
      name: name(l),
      places: data.places.filter((p) => p.locality_id === l.id),
    })),
  ].filter((g) => g.places.length > 0);

  return (
    <div className="account">
      <button className="link" onClick={onBack}>
        ← {t('back', lang)}
      </button>
      <h1>{t('yourSpot', lang)}</h1>
      <p className="muted">
        {data.waiting.text
          ? `${t('currentSpot', lang)}: ${data.waiting.text}`
          : t('noSpotSet', lang)}
      </p>
      <p>{t('pickSpot', lang)}</p>
      {saved && <p className="notice-ok">{t('spotSaved', lang)}</p>}
      {error && <p className="error">{error}</p>}

      {groups.map((g) => (
        <div key={g.id ?? 'town'} className="spot-group">
          <h2>{g.name}</h2>
          {g.places.map((p) => (
            <button
              key={p.id}
              className="job"
              disabled={busy !== null}
              onClick={() => void pick(p.id)}
            >
              <span className="job-place">
                {busy === p.id ? '…' : `📍 ${name(p)}`}
              </span>
            </button>
          ))}
        </div>
      ))}
      {groups.length === 0 && <p className="muted">{t('noPlacesHere', lang)}</p>}
    </div>
  );
}
