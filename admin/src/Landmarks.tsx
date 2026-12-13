import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  createLandmark,
  deleteLandmark,
  getLandmarks,
  getTowns,
  importLandmarks,
  patchLandmark,
  type LandmarkImportResult,
} from './api';
import { LandmarkMap } from './Map';
import { ActionNote, Notice, useApi } from './ui';

interface Town {
  id: string;
  name: string;
  name_kn: string | null;
  centre_lat: number;
  centre_lng: number;
  radius_km: number;
  active: boolean;
}

interface Landmark {
  id: string;
  area_id: string;
  name: string;
  name_kn: string | null;
  lat: number;
  lng: number;
  active: boolean;
  sort_order: number;
}

const blankDraft = { name: '', name_kn: '', order: '0' };

/**
 * One town's landmarks: the list on the left, every landmark plotted on the
 * right. Clicking empty map drops a new pin (name it, then add); clicking a pin
 * or a list row selects it for rename / hide / delete. The CSV import lives
 * here too, since this is where bulk editing happens.
 */
export function Landmarks() {
  const { id } = useParams();
  const { data: towns } = useApi<Town[]>(() => getTowns() as Promise<Town[]>, []);
  const town = towns?.find((t) => t.id === id) ?? null;

  const { data: places, error, loading, reload } = useApi<Landmark[]>(
    () => (id ? (getLandmarks(id) as Promise<Landmark[]>) : Promise.resolve([])),
    [id],
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ lat: number; lng: number } | null>(null);
  // Where the selected pin is being moved to; null until the office moves it.
  const [movedTo, setMovedTo] = useState<{ lat: number; lng: number } | null>(null);
  const [form, setForm] = useState(blankDraft);
  const [note, setNote] = useState<string | null>(null);
  const [csvText, setCsvText] = useState('');
  const [importResult, setImportResult] = useState<LandmarkImportResult | null>(null);

  const selected = places?.find((p) => p.id === selectedId) ?? null;

  // Selecting a pin loads its fields into the form; a map click starts a new one.
  useEffect(() => {
    setMovedTo(null);
    if (selected) {
      setForm({ name: selected.name, name_kn: selected.name_kn ?? '', order: String(selected.sort_order) });
      setDraft(null);
    }
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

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

  async function save(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    const at = movedTo ?? selected ?? draft;
    const lat = at?.lat;
    const lng = at?.lng;
    if (!id || lat === undefined || lng === undefined) {
      setNote('Pick a point on the map first.');
      return;
    }
    if (!form.name.trim()) {
      setNote('Could not save: a name is required.');
      return;
    }
    const body = {
      name: form.name.trim(),
      name_kn: form.name_kn.trim() || null,
      sort_order: Number(form.order) || 0,
    };
    if (selected) {
      // Include the pin only when it moved, so a plain rename sends no geometry.
      const moved = movedTo ? { lat, lng } : {};
      await act(() => patchLandmark(selected.id, { ...body, ...moved }), 'Place updated.');
    } else {
      await act(() => createLandmark(id, { ...body, lat, lng }), 'Place added.');
    }
    setSelectedId(null);
    setDraft(null);
    setMovedTo(null);
    setForm(blankDraft);
  }

  async function remove(): Promise<void> {
    if (!selected) return;
    await act(() => deleteLandmark(selected.id), 'Place deleted.');
    setSelectedId(null);
    setForm(blankDraft);
  }

  async function runImport(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!id || !csvText.trim()) return;
    setImportResult(null);
    try {
      setImportResult(await importLandmarks(id, csvText));
      void reload();
    } catch (err) {
      setNote(`Could not import: ${(err as Error).message}`);
    }
  }

  const centre = town ?? places?.[0] ?? null;

  return (
    <>
      <h1>
        Landmarks {town ? `- ${town.name}` : ''}
      </h1>
      <p className="muted">
        <Link to="/cities">Back to Towns</Link> · Click the map to drop a pin, or a pin to edit it.
      </p>

      <ActionNote note={note} />
      <Notice error={error} loading={loading} onRetry={reload} />

      <div className="split">
        <div className="split-list">
          <div className="panel">
            <h2>{selected ? 'Edit place' : draft ? 'New place' : 'Pick a place'}</h2>
            {!selected && !draft && (
              <p className="muted">Click a pin or the map to begin.</p>
            )}
            {(selected || draft) && (
              <form onSubmit={(e) => void save(e)}>
                <p className="muted" style={{ marginTop: 0 }}>
                  At {(movedTo ?? selected ?? draft)!.lat.toFixed(5)},{' '}
                  {(movedTo ?? selected ?? draft)!.lng.toFixed(5)}
                  {selected && (
                    <>
                      {' '}
                      - click the map or drag the pin to move it{movedTo ? ' (unsaved)' : ''}
                    </>
                  )}
                </p>
                <div className="row">
                  <input
                    placeholder="Place name (English)"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>
                <div className="row">
                  <input
                    placeholder="Kannada name (optional)"
                    value={form.name_kn}
                    onChange={(e) => setForm({ ...form, name_kn: e.target.value })}
                  />
                </div>
                <div className="row">
                  <input
                    placeholder="Order"
                    value={form.order}
                    onChange={(e) => setForm({ ...form, order: e.target.value })}
                    style={{ width: 80 }}
                  />
                  <button className="primary" type="submit">
                    {selected ? 'Save' : 'Add place'}
                  </button>
                  {selected ? (
                    <button className="danger" type="button" onClick={() => void remove()}>
                      Delete
                    </button>
                  ) : (
                    <button type="button" onClick={() => { setDraft(null); setForm(blankDraft); }}>
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          <div className="panel">
            <h2>Places ({places?.length ?? 0})</h2>
            <table>
              <tbody>
                {(places ?? []).map((p) => (
                  <tr
                    key={p.id}
                    className={`${p.id === selectedId ? 'selected' : ''} clickable`}
                    onClick={() => setSelectedId(p.id)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <span className={`badge ${p.active ? 'ok' : 'warn'}`}>{p.active ? 'on' : 'hidden'}</span>{' '}
                      {p.name}
                    </td>
                    <td className="muted">{p.name_kn ?? ''}</td>
                  </tr>
                ))}
                {(places ?? []).length === 0 && (
                  <tr>
                    <td className="muted">No places yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <form className="panel" onSubmit={(e) => void runImport(e)}>
            <h2>Import from CSV</h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Columns: <code>name,name_kn,lat,lng,sort_order</code>. Header optional, UTF-8.
            </p>
            <div className="row">
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void f.text().then((txt) => { setCsvText(txt); setImportResult(null); });
                }}
              />
            </div>
            <textarea
              value={csvText}
              onChange={(e) => { setCsvText(e.target.value); setImportResult(null); }}
              rows={4}
              style={{ width: '100%', fontFamily: 'monospace' }}
              placeholder="Bus Stand,ಬಸ್ ನಿಲ್ದಾಣ,15.2689,76.3909,1"
            />
            <div className="row">
              <button className="primary" type="submit" disabled={!csvText.trim()}>
                Import
              </button>
            </div>
            {importResult && (
              <div>
                <p className={importResult.skipped > 0 ? 'notice-bad' : 'notice-ok'}>
                  Added {importResult.added}, skipped {importResult.skipped}.
                </p>
                {importResult.errors.length > 0 && (
                  <ul>
                    {importResult.errors.map((e2, i) => (
                      <li key={i}>
                        Line {e2.line}: {e2.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </form>
        </div>

        <div className="panel">
          {centre ? (
            <LandmarkMap
              lat={'centre_lat' in centre ? centre.centre_lat : places![0].lat}
              lng={'centre_lng' in centre ? centre.centre_lng : places![0].lng}
              places={(places ?? []).map((p) =>
                p.id === selectedId && movedTo
                  ? { id: p.id, name: p.name, lat: movedTo.lat, lng: movedTo.lng }
                  : { id: p.id, name: p.name, lat: p.lat, lng: p.lng },
              )}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onMapClick={(lat, lng) => {
                setSelectedId(null);
                setDraft({ lat, lng });
                setForm(blankDraft);
              }}
              onMoveSelected={(lat, lng) => setMovedTo({ lat, lng })}
            />
          ) : (
            <p className="muted">Loading map…</p>
          )}
        </div>
      </div>
    </>
  );
}
