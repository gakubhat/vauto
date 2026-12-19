import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { createDriver, getDrivers, getTowns } from './api';
import { Notice, useApi, useAreaScope, type Town } from './ui';

interface Driver {
  id: string;
  phone: string;
  name: string | null;
  vehicle_no: string | null;
  radius_km: number;
  area_id: string | null;
  approval_status: string;
  subscription_until: string | null;
  rating_avg: number;
}

export function Drivers() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const approval = params.get('approval') ?? '';
  const subscription = params.get('subscription') ?? '';
  const q = params.get('q') ?? '';
  const { area, scopeControl } = useAreaScope();
  const [qInput, setQInput] = useState(q);
  const [showSeed, setShowSeed] = useState(false);
  const [towns, setTowns] = useState<Town[]>([]);
  const [form, setForm] = useState({ phone: '', name: '', vehicle_no: '', radius_km: 1, area_id: '' });

  useEffect(() => setQInput(q), [q]);
  useEffect(() => {
    void getTowns()
      .then((rows) => setTowns(rows as Town[]))
      .catch(() => setTowns([]));
  }, []);

  const search = new URLSearchParams();
  if (approval) search.set('approval', approval);
  if (subscription) search.set('subscription', subscription);
  if (q) search.set('q', q);
  if (area) search.set('area', area);

  const { data: rows, error, loading, reload } = useApi<Driver[]>(
    () => getDrivers(`?${search.toString()}`) as Promise<Driver[]>,
    [approval, subscription, q, area],
  );

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  }

  async function seed(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createDriver({ ...form, approval_status: 'approved' });
    } catch (err) {
      alert((err as Error).message);
      return;
    }
    setForm({ phone: '', name: '', vehicle_no: '', radius_km: 1, area_id: '' });
    setShowSeed(false);
    void reload();
  }

  function badge(d: Driver) {
    if (d.approval_status !== 'approved') return <span className="badge warn">{d.approval_status}</span>;
    const lapsed = d.subscription_until && new Date(d.subscription_until) < new Date();
    return lapsed ? <span className="badge bad">subscription lapsed</span> : <span className="badge ok">active</span>;
  }

  /** The list carries only the town id - the names come from the towns call. */
  const townName = (areaId: string | null): string | null =>
    areaId ? towns.find((t) => t.id === areaId)?.name ?? null : null;

  return (
    <>
      <h1>Drivers</h1>
      <div className="row">{scopeControl}</div>
      <div className="row">
        <input
          className="search"
          placeholder="Search name, phone, vehicle"
          value={qInput}
          onChange={(e) => setQInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') setParam('q', qInput.trim());
          }}
        />
        <button onClick={() => setParam('q', qInput.trim())}>Search</button>
        <select value={approval} onChange={(e) => setParam('approval', e.target.value)}>
          <option value="">all approvals</option>
          <option value="pending">pending KYC</option>
          <option value="approved">approved</option>
          <option value="suspended">suspended</option>
        </select>
        <select value={subscription} onChange={(e) => setParam('subscription', e.target.value)}>
          <option value="">all subscriptions</option>
          <option value="active">active</option>
          <option value="lapsed">lapsed</option>
        </select>
        <button className="primary" onClick={() => setShowSeed((s) => !s)}>
          Seed a driver
        </button>
      </div>

      {showSeed && (
        <div className="modal-backdrop" onClick={() => setShowSeed(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={seed}>
              <h2>New driver (approved immediately — no signup needed)</h2>
              <div className="row">
                <input
                  placeholder="Phone +91…"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  required
                />
                <input
                  placeholder="Name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <input
                  placeholder="Vehicle no"
                  value={form.vehicle_no}
                  onChange={(e) => setForm({ ...form, vehicle_no: e.target.value })}
                />
                <input
                  type="number"
                  placeholder="Radius km"
                  value={form.radius_km}
                  onChange={(e) => setForm({ ...form, radius_km: Number(e.target.value) })}
                />
                <select
                  value={form.area_id}
                  onChange={(e) => setForm({ ...form, area_id: e.target.value })}
                  required
                >
                  <option value="">Town…</option>
                  {towns.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="row">
                <button className="primary" type="submit">
                  Create
                </button>
                <button type="button" onClick={() => setShowSeed(false)}>
                  Cancel
                </button>
              </div>
              <p className="muted">
                Base location can be set on the driver detail page, or by the driver sending their
                location in WhatsApp. Set the town there too: a driver with no town is never offered
                a trip.
              </p>
            </form>
          </div>
        </div>
      )}

      <Notice error={error} loading={loading} onRetry={reload} />

      {rows && (
        <table className="mobile-cards">
          <thead>
            <tr>
              <th>Name</th>
              <th>Phone</th>
              <th>Vehicle</th>
              <th>Radius</th>
              <th>Town</th>
              <th>Status</th>
              <th>Rating</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id} className="row-link" onClick={() => navigate(`/drivers/${d.id}`)}>
                <td data-label="Name">
                  <Link to={`/drivers/${d.id}`}>{d.name ?? '—'}</Link>
                </td>
                <td data-label="Phone">{d.phone}</td>
                <td data-label="Vehicle">{d.vehicle_no ?? '—'}</td>
                <td data-label="Radius">{d.radius_km} km</td>
                <td data-label="Town">
                  {d.area_id ? (
                    <span className="badge ok">{townName(d.area_id) ?? 'town'}</span>
                  ) : (
                    <span className="badge warn">no town</span>
                  )}
                </td>
                <td data-label="Status">{badge(d)}</td>
                <td data-label="Rating">{d.rating_avg.toFixed(1)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="muted">
                  No drivers match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      )}
    </>
  );
}
