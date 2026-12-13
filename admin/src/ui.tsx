import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getTowns } from './api';

export interface Town {
  id: string;
  name: string;
  name_kn: string | null;
  active: boolean;
}

/**
 * The town scope, kept in the URL (`?area=<id>` or `?area=unassigned`) so it
 * survives reload, back/forward, and a link pasted to another staffer.
 * `area` is '' when unscoped. The town list is loaded once per page.
 */
export function useAreaScope(): {
  area: string;
  setArea: (value: string) => void;
  scopeControl: ReactElement;
} {
  const [params, setParams] = useSearchParams();
  const area = params.get('area') ?? '';
  const [towns, setTowns] = useState<Town[]>([]);

  useEffect(() => {
    void getTowns()
      .then((rows) => setTowns(rows as Town[]))
      .catch(() => setTowns([]));
  }, []);

  const setArea = useCallback(
    (value: string) => {
      const next = new URLSearchParams(params);
      if (value) next.set('area', value);
      else next.delete('area');
      // Any filter change resets paging.
      next.delete('page');
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  const current = area === 'unassigned' ? 'Unassigned' : towns.find((t) => t.id === area)?.name;
  const scopeControl = (
    <div className="scope">
      <label htmlFor="area-scope" className="scope-label">
        Town
      </label>
      <select
        id="area-scope"
        value={area}
        onChange={(e) => setArea(e.target.value)}
        className={area ? 'scope-set' : ''}
      >
        <option value="">All towns</option>
        {towns.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
            {t.active ? '' : ' (inactive)'}
          </option>
        ))}
        <option value="unassigned">Unassigned</option>
      </select>
      {area && (
        <button type="button" className="scope-clear" onClick={() => setArea('')} title="Clear the town filter">
          Clear
        </button>
      )}
      {area && <span className="scope-hint">Showing {current ?? 'one town'} only</span>}
    </div>
  );

  return { area, setArea, scopeControl };
}

/**
 * Fetch-and-render state for a page or panel.
 *
 * Every admin screen loads remote data; without this each one hand-rolled its
 * own loading flag, and a failed request silently looked like "Loading…"
 * forever. This makes the error visible and retryable.
 *
 * `deps` drives re-fetching (filters, ids, pages) - include everything the
 * fetch closure reads.
 */
export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fn());
    } catch (e) {
      setError((e as Error).message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, deps);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}

/** Renders nothing while fine; a spinner while loading; a retryable error. */
export function Notice({
  error,
  loading,
  onRetry,
}: {
  error?: string | null;
  loading?: boolean;
  onRetry?: () => void;
}) {
  if (loading) return <p className="muted">Loading…</p>;
  if (error)
    return (
      <p className="notice-bad">
        Could not load: {error}{' '}
        {onRetry && (
          <button onClick={() => void onRetry()} style={{ marginLeft: 8 }}>
            Retry
          </button>
        )}
      </p>
    );
  return null;
}

/** Inline result of a mutation: success in green, failure in red. */
export function ActionNote({ note }: { note: string | null }) {
  if (!note) return null;
  const bad = /error|could not|failed|must be/i.test(note);
  return <p className={bad ? 'notice-bad' : 'notice-ok'}>{note}</p>;
}
