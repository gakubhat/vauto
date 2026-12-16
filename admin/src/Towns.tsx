import { useState } from 'react';
import { Link } from 'react-router-dom';
import { createTown, getTownInterest, getTowns, patchTown } from './api';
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
  // Inline editing of one town: the map and the number fields share editForm,
  // so they can never disagree.
  const [editing, setEditing] = useState<string | null>(null);
  const [editForm, setEditForm] = useState(blankTown);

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

  function startEdit(t: Town): void {
    setEditing(t.id);
    setEditForm({
      name: t.name,
      name_kn: t.name_kn ?? '',
      centre_lat: String(t.centre_lat),
      centre_lng: String(t.centre_lng),
      radius_km: String(t.radius_km),
    });
  }

  async function saveEdit(t: Town): Promise<void> {
    const lat = Number(editForm.centre_lat);
    const lng = Number(editForm.centre_lng);
    const radius = Number(editForm.radius_km);
    if (
      !editForm.name.trim() ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      !Number.isInteger(radius) ||
      radius <= 0
    ) {
      setNote('Could not save: a name, numeric centre and positive whole radius are required.');
      return;
    }
    await act(
      () =>
        patchTown(t.id, {
          name: editForm.name.trim(),
          name_kn: editForm.name_kn.trim() || null,
          centre_lat: lat,
          centre_lng: lng,
          radius_km: radius,
        }),
      'Town updated.',
    );
    setEditing(null);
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

      {editing && (
        <div className="panel">
          <h2>Edit on the map</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Click the map to move the centre, drag the blue handle on the circle's edge to size
            the radius. The fields in the row below follow, and you can still type exact numbers.
          </p>
          <TownMap
            lat={Number(editForm.centre_lat) || 0}
            lng={Number(editForm.centre_lng) || 0}
            radiusKm={Number(editForm.radius_km) || 1}
            onChange={(next) =>
              setEditForm({
                ...editForm,
                centre_lat: next.lat.toFixed(6),
                centre_lng: next.lng.toFixed(6),
                radius_km: String(Math.round(next.radiusKm)),
              })
            }
          />
        </div>
      )}

      {towns && (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Kannada</th>
              <th>Centre</th>
              <th>Radius</th>
              <th>Active</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {towns.map((t) =>
              editing === t.id ? (
                <tr key={t.id}>
                  <td>
                    <input
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      style={{ width: 120 }}
                    />
                  </td>
                  <td>
                    <input
                      value={editForm.name_kn}
                      onChange={(e) => setEditForm({ ...editForm, name_kn: e.target.value })}
                      style={{ width: 120 }}
                    />
                  </td>
                  <td>
                    <input
                      value={editForm.centre_lat}
                      onChange={(e) => setEditForm({ ...editForm, centre_lat: e.target.value })}
                      style={{ width: 90 }}
                    />
                    <input
                      value={editForm.centre_lng}
                      onChange={(e) => setEditForm({ ...editForm, centre_lng: e.target.value })}
                      style={{ width: 90 }}
                    />
                  </td>
                  <td>
                    <input
                      value={editForm.radius_km}
                      onChange={(e) => setEditForm({ ...editForm, radius_km: e.target.value })}
                      style={{ width: 60 }}
                    />
                  </td>
                  <td>
                    <span className={`badge ${t.active ? 'ok' : 'warn'}`}>
                      {t.active ? 'active' : 'inactive'}
                    </span>
                  </td>
                  <td>
                    <button className="primary" onClick={() => void saveEdit(t)}>
                      Save
                    </button>
                    <button onClick={() => setEditing(null)}>Cancel</button>
                  </td>
                </tr>
              ) : (
                <tr key={t.id}>
                  <td>{t.name}</td>
                  <td>{t.name_kn ?? '—'}</td>
                  <td>
                    <a
                      href={`https://www.google.com/maps?q=${t.centre_lat},${t.centre_lng}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t.centre_lat.toFixed(4)}, {t.centre_lng.toFixed(4)}
                    </a>
                  </td>
                  <td>{t.radius_km} km</td>
                  <td>
                    <span className={`badge ${t.active ? 'ok' : 'warn'}`}>
                      {t.active ? 'active' : 'inactive'}
                    </span>
                  </td>
                  <td>
                    <button onClick={() => startEdit(t)}>Edit</button>
                    <button onClick={() => void act(() => patchTown(t.id, { active: !t.active }), 'Town updated.')}>
                      {t.active ? 'Deactivate' : 'Activate'}
                    </button>
                    <Link to={`/cities/${t.id}`} style={{ marginLeft: 8 }}>
                      Manage
                    </Link>
                  </td>
                </tr>
              ),
            )}
            {towns.length === 0 && (
              <tr>
                <td colSpan={6} className="muted">
                  No towns yet. Riders cannot book until one exists.
                </td>
              </tr>
            )}
          </tbody>
        </table>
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
