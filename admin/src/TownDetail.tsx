import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  createLocality,
  createPlace,
  deleteLocality,
  deletePlace,
  downloadTemplate,
  downloadTownFile,
  getLocalities,
  getPlaces,
  getTowns,
  importTownFile,
  patchLocality,
  patchPlace,
  patchTown,
  type TownFileSummary,
} from './api';
import { TownMapV2 as TownMap, TownPlacesMapV2 as TownPlacesMap } from './MapV2';
import { ActionNote, Notice, useApi } from './ui';

interface Town {
  id: string;
  name: string;
  name_kn: string | null;
  centre_lat: number;
  centre_lng: number;
  radius_km: number;
  place_snap_km: number | string;
  active: boolean;
}

interface Locality {
  id: string;
  area_id: string;
  name: string;
  name_kn: string | null;
  centre_lat: number | null;
  centre_lng: number | null;
  active: boolean;
  sort_order: number;
}

interface Place {
  id: string;
  area_id: string;
  locality_id: string | null;
  name: string;
  name_kn: string | null;
  lat: number;
  lng: number;
  active: boolean;
  sort_order: number;
  trip_count: number;
}

type FileName = 'towns' | 'localities' | 'places';

/**
 * One town, run from one page: overview, localities, places, map and data
 * files. Thin React over `api.ts` - every rule (name clashes, hide-or-delete,
 * CSV validation) lives on the server, where it is tested.
 */
export function TownDetail() {
  const { id } = useParams();
  const townsApi = useApi<Town[]>(() => getTowns() as Promise<Town[]>);
  const town = townsApi.data?.find((t) => t.id === id) ?? null;
  const localitiesApi = useApi<Locality[]>(
    () => (id ? (getLocalities(id) as Promise<Locality[]>) : Promise.resolve([])),
    [id],
  );
  const placesApi = useApi<Place[]>(
    () => (id ? (getPlaces(id) as Promise<Place[]>) : Promise.resolve([])),
    [id],
  );
  const [note, setNote] = useState<string | null>(null);
  // A map click either sets a new place pin or the centre of one locality.
  const [draft, setDraft] = useState<{ lat: number; lng: number } | null>(null);
  const [pinTarget, setPinTarget] = useState<
    { kind: 'locality'; loc: Locality } | { kind: 'place'; place: Place } | null
  >(null);
  // Filters both lists at once - the page already holds every row.
  const [q, setQ] = useState('');
  // While searching, both lists show together, so a name is found whatever it is.
  const searching = q.trim() !== '';
  // Everyday work first: the town's own settings are the rare job.
  const [tab, setTab] = useState<'localities' | 'places' | 'map' | 'data' | 'overview'>('localities');

  async function onMapClick(lat: number, lng: number): Promise<void> {
    if (pinTarget) {
      const target = pinTarget;
      setPinTarget(null);
      if (target.kind === 'locality') {
        await act(
          () => patchLocality(target.loc.id, { centre_lat: lat, centre_lng: lng }),
          `Pin set for ${target.loc.name}.`,
        );
      } else {
        await act(() => patchPlace(target.place.id, { lat, lng }), `Pin set for ${target.place.name}.`);
      }
      return;
    }
    setDraft({ lat, lng });
  }

  async function act(fn: () => Promise<unknown>, done: string): Promise<void> {
    setNote(null);
    try {
      await fn();
      setNote(done);
    } catch (e) {
      setNote(`Could not save: ${(e as Error).message}`);
      return;
    }
    await Promise.all([townsApi.reload(), localitiesApi.reload(), placesApi.reload()]);
  }

  if (!id) return <p className="notice-bad">No town in the link.</p>;
  if (townsApi.error) {
    return <Notice error={townsApi.error} loading={townsApi.loading} onRetry={townsApi.reload} />;
  }
  if (!town) return <p className="muted">Loading town…</p>;

  return (
    <>
      <h1>
        {town.name} {town.name_kn ? <span className="muted">· {town.name_kn}</span> : null}
      </h1>
      <p className="muted">
        <Link to="/cities">Back to Towns</Link> · Places live in localities, or at town level.
      </p>
      <ActionNote note={note} />

      <div className="row">
        <input
          className="search"
          placeholder="Search localities and places"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {q && (
          <button type="button" onClick={() => setQ('')}>
            Clear
          </button>
        )}
      </div>

      {!searching && (
        <div className="tabs" role="tablist">
        {(
          [
            ['localities', `Localities (${localitiesApi.data?.length ?? 0})`],
            ['places', `Places (${placesApi.data?.length ?? 0})`],
            ['map', 'Map'],
            ['data', 'Data'],
            ['overview', 'Town settings'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? 'tab active' : 'tab'}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
        </div>
      )}

      {(searching || tab === 'localities') && (
        <Localities
          localities={localitiesApi.data ?? []}
          places={placesApi.data ?? []}
          query={q}
          onAdd={(body) => act(() => createLocality(town.id, body), 'Area added.')}
          onEdit={(locId, body) => act(() => patchLocality(locId, body), 'Area updated.')}
          onSetPin={(loc) => {
            setQ('');
            setPinTarget({ kind: 'locality', loc });
          }}
          onDelete={(loc) => {
            const moved = (placesApi.data ?? []).filter((p) => p.locality_id === loc.id).length;
            if (!window.confirm(`Delete ${loc.name}?`)) return;
            if (!window.confirm(`${moved} place(s) will move to town level. Delete anyway?`)) return;
            void act(() => deleteLocality(loc.id), 'Area deleted.');
          }}
        />
      )}

      {(searching || tab === 'places') && (
        <Places
          town={town}
          localities={localitiesApi.data ?? []}
          places={placesApi.data ?? []}
          query={q}
          onAdd={(body) => act(() => createPlace(town.id, body), 'Place added.')}
          onEdit={(placeId, body) => act(() => patchPlace(placeId, body), 'Place updated.')}
          onMove={(placeId, localityId) =>
            act(() => patchPlace(placeId, { locality_id: localityId }), 'Place moved.')
          }
          onSetPin={(place) => setPinTarget({ kind: 'place', place })}
          draft={draft}
          onDelete={(p) => {
            if (!window.confirm(`Delete ${p.name}?`)) return;
            void act(() => deletePlace(p.id), 'Place deleted.');
          }}
        />
      )}

      {!searching && tab === 'map' && (
        <>
          {draft ? (
            <p className="muted">
              New pin: {draft.lat.toFixed(5)}, {draft.lng.toFixed(5)} - the Add form in Places uses it.
            </p>
          ) : (
            <p className="muted">
              Tap the map to pick a pin for a new place, or use the Pin cell in either list.
            </p>
          )}
          <TownMapPanel
            town={town}
            localities={localitiesApi.data ?? []}
            places={placesApi.data ?? []}
            draft={draft}
            pinFor={null}
            onMapClick={(lat, lng) => void onMapClick(lat, lng)}
          />
        </>
      )}

      {!searching && tab === 'data' && (
        <Data
          town={town}
          onImported={() =>
            void Promise.all([townsApi.reload(), localitiesApi.reload(), placesApi.reload()])
          }
        />
      )}

      {!searching && tab === 'overview' && (
        <Overview town={town} onSave={(body) => act(() => patchTown(town.id, body), 'Town updated.')} />
      )}

      {/* The one thing that stays a modal: picking a pin on the map. */}
      {pinTarget && (
        <div className="modal-backdrop" onClick={() => setPinTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>
              Set the pin for {pinTarget.kind === 'locality' ? pinTarget.loc.name : pinTarget.place.name}
            </h3>
            <p className="muted">Tap the map to place it.</p>
            <TownMapPanel
              town={town}
              localities={localitiesApi.data ?? []}
              places={placesApi.data ?? []}
              draft={draft}
              pinFor={pinTarget.kind === 'locality' ? pinTarget.loc : null}
              onMapClick={(lat, lng) => void onMapClick(lat, lng)}
            />
            <div className="row">
              <button onClick={() => setPinTarget(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ── Overview ───────────────────────────────────────────────────────────

function Overview({ town, onSave }: { town: Town; onSave: (body: unknown) => void }) {
  const [form, setForm] = useState({
    name: town.name,
    name_kn: town.name_kn ?? '',
    place_snap_km: String(town.place_snap_km ?? 1),
    active: town.active,
    centre_lat: town.centre_lat,
    centre_lng: town.centre_lng,
    radius_km: town.radius_km,
  });
  useEffect(() => {
    setForm({
      name: town.name,
      name_kn: town.name_kn ?? '',
      place_snap_km: String(town.place_snap_km ?? 1),
      active: town.active,
      centre_lat: town.centre_lat,
      centre_lng: town.centre_lng,
      radius_km: town.radius_km,
    });
  }, [town]);
  return (
    <div className="panel">
      <h2>Overview</h2>
      <div className="row">
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ width: 160 }} />
        <input
          placeholder="Kannada name"
          value={form.name_kn}
          onChange={(e) => setForm({ ...form, name_kn: e.target.value })}
          style={{ width: 180 }}
        />
        <label title="How near a place must be to label a shared pin 'near X'">
          Near a place within{' '}
          <input
            value={form.place_snap_km}
            onChange={(e) => setForm({ ...form, place_snap_km: e.target.value })}
            style={{ width: 60 }}
          />{' '}
          km
        </label>
        <label>
          <input
            type="checkbox"
            checked={form.active}
            onChange={(e) => setForm({ ...form, active: e.target.checked })}
          />{' '}
          active
        </label>
        <button
          className="primary"
          onClick={() =>
            onSave({
              name: form.name,
              name_kn: form.name_kn.trim() || null,
              place_snap_km: Number(form.place_snap_km),
              active: form.active,
              centre_lat: form.centre_lat,
              centre_lng: form.centre_lng,
              radius_km: form.radius_km,
            })
          }
        >
          Save
        </button>
      </div>
      <TownMap
        lat={town.centre_lat}
        lng={town.centre_lng}
        radiusKm={town.radius_km}
        height={280}
        onChange={(next) =>
          setForm({
            ...form,
            centre_lat: next.lat,
            centre_lng: next.lng,
            radius_km: Math.round(next.radiusKm),
          })
        }
      />
    </div>
  );
}

// ── Shared cell ─────────────────────────────────────────────────────────

/** A value you click to edit in place - Excel-like, no Edit mode. */
function EditableCell({
  value,
  onSave,
  placeholder = 'add',
}: {
  value: string;
  onSave: (next: string) => void;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null) {
    return (
      <button type="button" className="cell-value" title="Click to edit" onClick={() => setDraft(value)}>
        {value || <span className="muted">{placeholder}</span>}
      </button>
    );
  }
  const commit = (): void => {
    const next = draft;
    setDraft(null);
    if (next !== value) onSave(next);
  };
  return (
    <input
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}

// ── Localities ─────────────────────────────────────────────────────────

const blankLocality = { name: '', name_kn: '', order: '0' };

function Localities({
  localities,
  places,
  query,
  onAdd,
  onEdit,
  onSetPin,
  onDelete,
}: {
  localities: Locality[];
  places: Place[];
  query: string;
  onAdd: (body: unknown) => void;
  onEdit: (id: string, body: unknown) => void;
  onSetPin: (loc: Locality) => void;
  onDelete: (loc: Locality) => void;
}) {
  const [form, setForm] = useState(blankLocality);
  const [adding, setAdding] = useState(false);
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? localities.filter((l) => `${l.name} ${l.name_kn ?? ''}`.toLowerCase().includes(needle))
    : localities;

  function save(): void {
    const body = { name: form.name.trim(), name_kn: form.name_kn.trim() || null, sort_order: Number(form.order) || 0 };
    if (!body.name) return;
    onAdd(body);
    setForm(blankLocality);
    setAdding(false);
  }
  const count = (locId: string): number => places.filter((p) => p.locality_id === locId).length;

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Localities ({localities.length})</h2>
        <button className="primary" onClick={() => setAdding(true)}>
          Add area
        </button>
      </div>
      <table className="mobile-cards">
        <thead>
          <tr>
            <th>Name</th>
            <th>Kannada</th>
            <th>Pin</th>
            <th>Places</th>
            <th>Order</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {visible.map((l) => (
            <tr key={l.id}>
              <td data-label="Name">
                <EditableCell value={l.name} onSave={(name) => onEdit(l.id, { name })} />
              </td>
              <td className="muted" data-label="Kannada">
                <EditableCell
                  value={l.name_kn ?? ''}
                  onSave={(name_kn) => onEdit(l.id, { name_kn: name_kn.trim() || null })}
                />
              </td>
              <td className="muted" data-label="Pin">
                <button type="button" className="cell-link" onClick={() => onSetPin(l)} title="Set the centre pin on the map">
                  {l.centre_lat === null ? 'set pin' : `${l.centre_lat.toFixed(4)}, ${l.centre_lng?.toFixed(4)}`}
                </button>
              </td>
              <td data-label="Places">{count(l.id)}</td>
              <td data-label="Order">
                <EditableCell value={String(l.sort_order)} onSave={(v) => onEdit(l.id, { sort_order: Number(v) || 0 })} />
              </td>
              <td data-label="Actions">
                <label className="switch" title={l.active ? 'Shown to riders' : 'Hidden from riders'}>
                  <input
                    type="checkbox"
                    aria-label={l.active ? 'Shown' : 'Hidden'}
                    checked={l.active}
                    onChange={() => onEdit(l.id, { active: !l.active })}
                  />
                </label>
                <button className="danger-outline" onClick={() => onDelete(l)}>
                  Delete
                </button>
              </td>
            </tr>
          ))}
          {visible.length === 0 && (
            <tr>
              <td colSpan={6} className="muted">
                {needle ? 'No matching locality.' : 'No localities yet - every place is at town level.'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {!needle && adding && (
        <div className="modal-backdrop" onClick={() => setAdding(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Add an area</h3>
            <div className="row">
              <input placeholder="Area name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input
                placeholder="Kannada (optional)"
                value={form.name_kn}
                onChange={(e) => setForm({ ...form, name_kn: e.target.value })}
              />
              <input
                placeholder="Order"
                value={form.order}
                onChange={(e) => setForm({ ...form, order: e.target.value })}
                style={{ width: 70 }}
              />
            </div>
            <div className="row">
              <button className="primary" onClick={save}>
                Add area
              </button>
              <button onClick={() => setAdding(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
      <p className="muted">
        A locality is a label, not a boundary. Its centre pin (tap the Pin cell) is only for the map and for
        labelling a nearby shared pin. Click any value to edit it.
      </p>
    </div>
  );
}

// ── Places ─────────────────────────────────────────────────────────────

const blankPlace = { name: '', name_kn: '', order: '0', group: '' };

function Places({
  town,
  localities,
  places,
  query,
  onAdd,
  onEdit,
  onMove,
  onSetPin,
  onDelete,
  draft,
}: {
  town: Town;
  localities: Locality[];
  places: Place[];
  query: string;
  onAdd: (body: unknown) => void;
  onEdit: (id: string, body: unknown) => void;
  onMove: (id: string, localityId: string | null) => void;
  onSetPin: (p: Place) => void;
  onDelete: (p: Place) => void;
  draft: { lat: number; lng: number } | null;
}) {
  const [form, setForm] = useState(blankPlace);
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [adding, setAdding] = useState(false);
  // 86 places is a wall - each group folds. Town level starts open.
  const [openGroups, setOpenGroups] = useState<Set<string>>(new Set(['town']));
  const toggleGroup = (id: string | null): void => {
    const key = id ?? 'town';
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // A map click fills the coordinates of the add form.
  useEffect(() => {
    if (!draft) return;
    setLat(String(draft.lat));
    setLng(String(draft.lng));
  }, [draft]);

  function save(): void {
    const body = {
      name: form.name.trim(),
      name_kn: form.name_kn.trim() || null,
      sort_order: Number(form.order) || 0,
      locality_id: form.group || null,
      lat: Number(lat),
      lng: Number(lng),
    };
    if (!body.name || !Number.isFinite(body.lat) || !Number.isFinite(body.lng)) return;
    onAdd(body);
    setForm(blankPlace);
    setLat('');
    setLng('');
    setAdding(false);
  }

  const needle = query.trim().toLowerCase();
  const matches = (p: Place): boolean =>
    !needle || `${p.name} ${p.name_kn ?? ''}`.toLowerCase().includes(needle);
  const groups: Array<{ id: string | null; name: string; rows: Place[] }> = [
    { id: null, name: 'Town level', rows: places.filter((p) => !p.locality_id).filter(matches) },
    ...localities.map((l) => ({
      id: l.id,
      name: l.name,
      rows: places.filter((p) => p.locality_id === l.id).filter(matches),
    })),
  ].filter((g) => !needle || g.rows.length > 0);
  // While searching every remaining group is open - the matches are the point.
  const isOpen = (id: string | null): boolean => needle !== '' || openGroups.has(id ?? 'town');

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Places ({places.length})</h2>
        <button className="primary" onClick={() => setAdding(true)}>
          Add a place
        </button>
      </div>
      {groups.map((g) => (
        <div key={g.id ?? 'town'}>
          <h3 className="group-heading">
            <button type="button" className="group-toggle" aria-expanded={isOpen(g.id)} onClick={() => toggleGroup(g.id)}>
              <span>
                {isOpen(g.id) ? '▾' : '▸'} {g.name}
              </span>
              <span className="muted">({g.rows.length})</span>
            </button>
          </h3>
          {isOpen(g.id) && (
            <table className="mobile-cards">
              <tbody>
                {g.rows.map((p) => (
                  <tr key={p.id}>
                    <td data-label="Name">
                      <EditableCell value={p.name} onSave={(name) => onEdit(p.id, { name })} />
                    </td>
                    <td className="muted" data-label="Kannada">
                      <EditableCell
                        value={p.name_kn ?? ''}
                        onSave={(name_kn) => onEdit(p.id, { name_kn: name_kn.trim() || null })}
                      />
                    </td>
                    <td data-label="Area">
                      <select value={p.locality_id ?? ''} onChange={(e) => onMove(p.id, e.target.value || null)}>
                        <option value="">Town level</option>
                        {localities.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td data-label="Order">
                      <EditableCell
                        value={String(p.sort_order)}
                        onSave={(v) => onEdit(p.id, { sort_order: Number(v) || 0 })}
                      />
                    </td>
                    <td className="muted" data-label="Pin">
                      <button type="button" className="cell-link" onClick={() => onSetPin(p)} title="Set the pin on the map">
                        {p.lat.toFixed(4)}, {p.lng.toFixed(4)}
                      </button>
                    </td>
                    <td data-label="Actions">
                      <label className="switch" title={p.active ? 'Offered to riders' : 'Hidden from riders'}>
                        <input
                          type="checkbox"
                          aria-label={p.active ? 'Shown' : 'Hidden'}
                          checked={p.active}
                          onChange={() => onEdit(p.id, { active: !p.active })}
                        />
                      </label>
                      {p.trip_count > 0 ? (
                        <button disabled title={`Used by ${p.trip_count} trip(s) - hide it instead`}>
                          used by {p.trip_count}
                        </button>
                      ) : (
                        <button className="danger-outline" onClick={() => onDelete(p)}>
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {g.rows.length === 0 && (
                  <tr>
                    <td className="muted">None.</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      ))}
      {needle && groups.length === 0 && <p className="muted">No matching place.</p>}

      {adding && (
        <div className="modal-backdrop" onClick={() => setAdding(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Add a place</h3>
            <div className="row">
              <input placeholder="Place name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <input
                placeholder="Kannada (optional)"
                value={form.name_kn}
                onChange={(e) => setForm({ ...form, name_kn: e.target.value })}
              />
              <select value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value })}>
                <option value="">Town level</option>
                {localities.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
              <input
                placeholder="Order"
                value={form.order}
                onChange={(e) => setForm({ ...form, order: e.target.value })}
                style={{ width: 70 }}
              />
            </div>
            <div className="row">
              <input placeholder="Lat" value={lat} onChange={(e) => setLat(e.target.value)} style={{ width: 130 }} />
              <input placeholder="Lng" value={lng} onChange={(e) => setLng(e.target.value)} style={{ width: 130 }} />
              <span className="muted">or tap the map</span>
            </div>
            <TownMapPanel
              town={town}
              localities={localities}
              places={places}
              draft={
                lat !== '' && lng !== '' && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
                  ? { lat: Number(lat), lng: Number(lng) }
                  : null
              }
              pinFor={null}
              onMapClick={(la, ln) => {
                setLat(String(la));
                setLng(String(ln));
              }}
            />
            <div className="row">
              <button className="primary" onClick={save}>
                Add place
              </button>
              <button onClick={() => setAdding(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Map ────────────────────────────────────────────────────────────────

function TownMapPanel({
  town,
  localities,
  places,
  draft,
  pinFor,
  onMapClick,
}: {
  town: Town;
  localities: Locality[];
  places: Place[];
  draft: { lat: number; lng: number } | null;
  pinFor: Locality | null;
  onMapClick: (lat: number, lng: number) => void;
}) {
  const [filter, setFilter] = useState('all');
  const [selectedPlace, setSelectedPlace] = useState<string | null>(null);
  return (
    <div className="panel">
      <div className="row">
        <label>
          Filter{' '}
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="town">Town level</option>
            {localities.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <span className="muted">
          {pinFor ? `Click the map to set the pin for ${pinFor.name}.` : 'Click empty map to drop a new pin.'}
        </span>
        {draft && (
          <span className="muted">
            Pin at {draft.lat.toFixed(5)}, {draft.lng.toFixed(5)}
          </span>
        )}
      </div>
      <TownPlacesMap
        centreLat={town.centre_lat}
        centreLng={town.centre_lng}
        radiusKm={town.radius_km}
        localities={localities.map((l) => ({ id: l.id, name: l.name, lat: l.centre_lat, lng: l.centre_lng }))}
        places={places.map((p) => ({
          id: p.id,
          name: p.name,
          lat: p.lat,
          lng: p.lng,
          group: p.locality_id,
          active: p.active,
        }))}
        filter={filter}
        selectedPlaceId={selectedPlace}
        draft={draft}
        onSelectPlace={setSelectedPlace}
        onMapClick={onMapClick}
      />
    </div>
  );
}

// ── Data files ─────────────────────────────────────────────────────────

function Data({ town, onImported }: { town: Town; onImported: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [summary, setSummary] = useState<TownFileSummary | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>, done: string): Promise<void> {
    setNote(null);
    try {
      await fn();
      setNote(done);
    } catch (e) {
      setNote(`Could not finish: ${(e as Error).message}`);
    }
  }

  async function importFile(file: FileName, f: File | undefined): Promise<void> {
    if (!f) return;
    setBusy(file);
    setSummary(null);
    try {
      const summary = await importTownFile(town.id, file, await f.text());
      setSummary(summary);
      onImported();
    } catch (e) {
      const message = (e as Error).message;
      setNote(`Could not import: ${message}`);
    } finally {
      setBusy(null);
    }
  }

  const files: FileName[] = ['towns', 'localities', 'places'];
  return (
    <div className="panel">
      <h2>Data</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        Export keeps ids first, so a file can be edited and imported back. Import never deletes a row. Import
        localities before places.
      </p>
      <ActionNote note={note} />
      <div className="row">
        {files.map((f) => (
          <button key={`e-${f}`} onClick={() => void run(() => downloadTownFile(town.id, f), `Exported ${f}.csv`)}>
            Export {f}.csv
          </button>
        ))}
      </div>
      <div className="row">
        {files.map((f) => (
          <button
            key={`t-${f}`}
            onClick={() => void run(() => downloadTemplate(town.id, f), `Downloaded the ${f} template`)}
          >
            {f} template
          </button>
        ))}
        <button onClick={() => void run(() => downloadTemplate(town.id, 'readme'), 'Downloaded README.txt')}>
          README
        </button>
      </div>
      {files.map((f) => (
        <div className="row" key={`i-${f}`}>
          <strong style={{ width: 90 }}>{f}.csv</strong>
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={busy !== null}
            onChange={(e) => {
              const picked = e.target.files?.[0];
              e.target.value = '';
              void importFile(f, picked);
            }}
          />
          {busy === f && <span className="muted">Importing…</span>}
        </div>
      ))}
      {summary && (
        <div>
          <p className="notice-ok">
            {summary.file}: {summary.added} added, {summary.updated} updated, {summary.skipped} skipped.
          </p>
          {summary.warnings.length > 0 && (
            <ul className="notice-warn">
              {summary.warnings.map((w, i) => (
                <li key={i}>
                  Line {w.line}: {w.reason} (imported anyway)
                </li>
              ))}
            </ul>
          )}
          {summary.no_kannada.length > 0 && (
            <p className="notice-warn">
              No Kannada name for {summary.no_kannada.length} place(s): {summary.no_kannada.join(', ')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
