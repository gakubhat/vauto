import { useState } from 'react';
import { Link } from 'react-router-dom';
import { createTown, getTownInterest, getTowns } from './api';
import { ActionNote, Notice, useApi } from './ui';
import { TownMapV2 as TownMap } from './MapV2';

interface Town {
  id: string;
  name: string;
  name_kn: string | null;
  centre_lat: number;
  centre_lng: number;
  radius_km: number;
  active: boolean;
}

interface Interest {
  town: string;
  count: number;
  last: string;
}

const blankTown = { name: '', name_kn: '', centre_lat: '', centre_lng: '', radius_km: '15' };

/**
 * The towns, and the only place they are created or activated. A town's
 * landmarks live on their own page (the Places link), and the map here edits
 * the centre and radius, which is what matching and the pin check actually use.
 */
export function Towns() {
  const { data: towns, error, loading, reload } = useApi<Town[]>(() => getTowns() as Promise<Town[]>);
  const { data: interest } = useApi<Interest[]>(() => getTownInterest() as Promise<Interest[]>);
  const [form, setForm] = useState(blankTown);
  const [note, setNote] = useState<string | null>(null);

  // The add-map opens somewhere sensible: the first town if any, else Hosapete.
  const first = towns?.[0];
  const addMapStart = first
    ? { lat: first.centre_lat, lng: first.centre_lng }
    : { lat: 15.2689, lng: 76.3909 };

  async function act(fn: () => Promise<unknown>, done: string): Promise<void> {
    setNote(null);
    try {
      await fn();
      setNote(done);
    } catch (e) {
      setNote(`Could not save: ${(e as Error).message}`);
      return;
    }
    void reload();
  }

  async function addTown(e: React.FormEvent) {
    e.preventDefault();
    const lat = Number(form.centre_lat);
    const lng = Number(form.centre_lng);
    const radius = Number(form.radius_km);
    if (!form.name.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isInteger(radius)) {
      setNote('Could not save: a name, numeric centre and whole-number radius are required.');
      return;
    }
    await act(
      () =>
        createTown({
          name: form.name.trim(),
          name_kn: form.name_kn.trim() || null,
          centre_lat: lat,
          centre_lng: lng,
          radius_km: radius,
        }),
      'Town added.',
    );
    setForm(blankTown);
  }

  return (
    <>
      <h1>Towns</h1>
      <p className="muted">
        A town is a centre and a radius. Riders pick one, drivers belong to one, and a trip only
        matches drivers in its town. A shared pickup pin must fall inside the town's circle.
      </p>

      <ActionNote note={note} />
      <Notice error={error} loading={loading} onRetry={reload} />

      {towns && (
        <div className="town-cards">
          {towns.map((t) => (
            <Link key={t.id} to={`/cities/${t.id}`} className="town-card">
              {t.name}
            </Link>
          ))}
          {towns.length === 0 && <p className="muted">No towns yet. Riders cannot book until one exists.</p>}
        </div>
      )}

      <div className="panel">
        <h2>Towns riders asked for</h2>
        <p className="muted">
          Riders who tapped <em>Not listed</em>. Counts only - no launch date is ever promised.
        </p>
        <table>
          <thead>
            <tr>
              <th>Town</th>
              <th>Asks</th>
              <th>Last ask</th>
            </tr>
          </thead>
          <tbody>
            {(interest ?? []).map((i) => (
              <tr key={i.town}>
                <td>{i.town}</td>
                <td>{i.count}</td>
                <td>{new Date(i.last).toLocaleString()}</td>
              </tr>
            ))}
            {(interest ?? []).length === 0 && (
              <tr>
                <td colSpan={3} className="muted">
                  Nobody has asked for an unlisted town yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <form className="panel" onSubmit={addTown}>
        <h2>Add a town</h2>
        <div className="row">
          <input
            placeholder="Name (English)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            style={{ width: 170 }}
            required
          />
          <input
            placeholder="Name (Kannada, optional)"
            value={form.name_kn}
            onChange={(e) => setForm({ ...form, name_kn: e.target.value })}
            style={{ width: 200 }}
          />
        </div>
        <TownMap
          lat={Number(form.centre_lat) || addMapStart.lat}
          lng={Number(form.centre_lng) || addMapStart.lng}
          radiusKm={Number(form.radius_km) || 15}
          onChange={(next) =>
            setForm({
              ...form,
              centre_lat: next.lat.toFixed(6),
              centre_lng: next.lng.toFixed(6),
              radius_km: String(Math.round(next.radiusKm)),
            })
          }
        />
        <div className="row">
          <input
            placeholder="Centre lat"
            value={form.centre_lat}
            onChange={(e) => setForm({ ...form, centre_lat: e.target.value })}
            style={{ width: 140 }}
          />
          <input
            placeholder="Centre lng"
            value={form.centre_lng}
            onChange={(e) => setForm({ ...form, centre_lng: e.target.value })}
            style={{ width: 140 }}
          />
          <input
            placeholder="Radius km"
            value={form.radius_km}
            onChange={(e) => setForm({ ...form, radius_km: e.target.value })}
            style={{ width: 100 }}
          />
          <button className="primary" type="submit">
            Add town
          </button>
        </div>
        <p className="muted">
          Click the map to set the centre and drag the circle's edge to size the radius, or type
          exact numbers. The radius should cover the whole town but stop short of the next one.
        </p>
      </form>
    </>
  );
}
