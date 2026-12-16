const BASE = '/api';

async function request(path: string, opts?: RequestInit) {
  const token = sessionStorage.getItem('token');
  const res = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: {
      ...opts?.headers,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });
  if (res.status === 401) {
    sessionStorage.removeItem('token');
    window.location.reload();
    throw new Error('Session expired');
  }
  if (!res.ok) {
    // The server always answers /api/* with JSON, but never assume it.
    let message = res.statusText;
    try {
      const body = (await res.json()) as {
        error?: string;
        errors?: Array<{ line: number; reason: string }>;
      };
      message = body.error ?? message;
      // A CSV import refuses the whole file and lists every bad line.
      if (body.errors?.length) {
        message += ` - ${body.errors.map((e) => `line ${e.line}: ${e.reason}`).join('; ')}`;
      }
    } catch {
      /* keep statusText */
    }
    throw new Error(message);
  }
  return res.json();
}

export async function login(phone: string, password: string): Promise<void> {
  const res = await fetch(`${BASE}/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  });
  if (!res.ok) throw new Error('Invalid credentials');
  const data = (await res.json()) as { token: string };
  sessionStorage.setItem('token', data.token);
}

const admin = (p: string) => `/admin${p}`;

export const getMe = () => request(admin('/me'));
export const deleteDriver = (id: string) =>
  request(admin(`/drivers/${id}`), { method: 'DELETE' });
export const deleteRider = (id: string) =>
  request(admin(`/riders/${id}`), { method: 'DELETE' });

export const getStats = (area = '') => request(admin(`/stats${qs({ area })}`));
export const getDrivers = (params = '') => request(admin(`/drivers${params}`));
export const getDriver = (id: string) => request(admin(`/drivers/${id}`));
export const createDriver = (body: unknown) =>
  request(admin('/drivers'), { method: 'POST', body: JSON.stringify(body) });
export const patchDriver = (id: string, body: unknown) =>
  request(admin(`/drivers/${id}`), { method: 'PATCH', body: JSON.stringify(body) });
export const setApproval = (id: string, action: string) =>
  request(admin(`/drivers/${id}/approval`), { method: 'POST', body: JSON.stringify({ action }) });
export const recordSubscription = (id: string, body: unknown) =>
  request(admin(`/drivers/${id}/subscription`), { method: 'POST', body: JSON.stringify(body) });

/**
 * Shrink a phone photo before upload. The server buffers the raw body with a
 * 6 MB limit, and a camera photo is often larger than that, so the longest side
 * is scaled to 1600px and re-encoded as JPEG. Anything the browser cannot
 * decode (HEIC on most non-Apple browsers) throws with a plain message.
 */
export async function compressImage(file: File, maxSide = 1600, quality = 0.8): Promise<File> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('This photo format cannot be read here. Take the photo again.'));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) return file;
    const name = file.name.replace(/\.[^.]+$/, '') || 'photo';
    return new File([blob], `${name}.jpg`, { type: 'image/jpeg' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Upload one KYC image. The file is the raw request body, so this cannot use
 * request(), which always sends Content-Type: application/json.
 */
export async function uploadDriverKyc(id: string, slot: string, file: File): Promise<void> {
  const res = await fetch(`${BASE}/admin/drivers/${id}/kyc/${slot}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sessionStorage.getItem('token')}`,
      'Content-Type': file.type || 'image/jpeg',
    },
    body: file,
  });
  if (res.status === 401) {
    sessionStorage.removeItem('token');
    window.location.reload();
    throw new Error('Session expired');
  }
  if (!res.ok) {
    let message = res.statusText;
    try {
      message = ((await res.json()) as { error?: string }).error ?? message;
    } catch {
      /* keep statusText */
    }
    throw new Error(message);
  }
}

/** Ask the driver to re-send their KYC documents on WhatsApp. */
export const requestDriverKyc = (id: string) =>
  request(admin(`/drivers/${id}/request-kyc`), { method: 'POST' });

/** Force a phone onto one flow, or 'auto' to clear the override. */
export const setDriverRole = (id: string, role: string) =>
  request(admin(`/drivers/${id}/role`), { method: 'POST', body: JSON.stringify({ role }) });
export const setRiderRole = (id: string, role: string) =>
  request(admin(`/riders/${id}/role`), { method: 'POST', body: JSON.stringify({ role }) });

export const getRiders = (params = '') => request(admin(`/riders${params}`));
export const getRider = (id: string) => request(admin(`/riders/${id}`));
export const patchRider = (id: string, body: unknown) =>
  request(admin(`/riders/${id}`), { method: 'PATCH', body: JSON.stringify(body) });

export const getTrips = (params = '') => request(admin(`/trips${params}`));
export const getTrip = (id: string) => request(admin(`/trips/${id}`));
export const setTripStatus = (
  id: string,
  body: { status: string; reason?: string; resolution_note?: string },
) => request(admin(`/trips/${id}/status`), { method: 'POST', body: JSON.stringify(body) });

export const getSessions = () => request(admin('/sessions'));
export const resetSession = (phone: string, to: 'idle' | 'clear' = 'idle') =>
  request(admin(`/sessions/${encodeURIComponent(phone)}/reset`), {
    method: 'POST',
    body: JSON.stringify({ to }),
  });
export const getRecover = (phone: string) => request(admin(`/recover/${encodeURIComponent(phone)}`));
export const getHelpRequests = (openOnly = true) => request(admin(`/help${openOnly ? '?open=1' : ''}`));
export const closeHelpRequest = (id: string) =>
  request(admin(`/help/${id}/close`), { method: 'POST' });
export const reopenHelpRequest = (id: string) =>
  request(admin(`/help/${id}/reopen`), { method: 'POST' });
export const getSettings = () => request(admin('/settings'));
export const putSettings = (body: unknown) =>
  request(admin('/settings'), { method: 'PUT', body: JSON.stringify(body) });
// Towns, localities and places
export const getTowns = () => request(admin('/areas'));
export const createTown = (body: unknown) =>
  request(admin('/areas'), { method: 'POST', body: JSON.stringify(body) });
export const patchTown = (id: string, body: unknown) =>
  request(admin(`/areas/${id}`), { method: 'PATCH', body: JSON.stringify(body) });

export const getLocalities = (areaId: string) => request(admin(`/areas/${areaId}/localities`));
export const createLocality = (areaId: string, body: unknown) =>
  request(admin(`/areas/${areaId}/localities`), { method: 'POST', body: JSON.stringify(body) });
export const patchLocality = (id: string, body: unknown) =>
  request(admin(`/localities/${id}`), { method: 'PATCH', body: JSON.stringify(body) });
export const deleteLocality = (id: string) =>
  request(admin(`/localities/${id}`), { method: 'DELETE' }) as Promise<{
    ok: boolean;
    moved_places: number;
  }>;

export const getPlaces = (areaId: string) => request(admin(`/areas/${areaId}/places`));
export const createPlace = (areaId: string, body: unknown) =>
  request(admin(`/areas/${areaId}/places`), { method: 'POST', body: JSON.stringify(body) });
export const patchPlace = (id: string, body: unknown) =>
  request(admin(`/landmarks/${id}`), { method: 'PATCH', body: JSON.stringify(body) });
export const deletePlace = (id: string) =>
  request(admin(`/landmarks/${id}`), { method: 'DELETE' });

export interface TownFileSummary {
  file: string;
  added: number;
  updated: number;
  skipped: number;
  warnings: Array<{ line: number; reason: string }>;
  no_kannada: string[];
}
export const importTownFile = (areaId: string, file: string, csv: string) =>
  request(admin(`/areas/${areaId}/import`), {
    method: 'POST',
    body: JSON.stringify({ file, csv }),
  }) as Promise<TownFileSummary>;

/**
 * Downloads need the Bearer token, so a plain <a href> cannot work: fetch the
 * file, then hand the browser a blob with a filename.
 */
async function download(path: string, filename: string): Promise<void> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Bearer ${sessionStorage.getItem('token')}` },
  });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const downloadTownFile = (areaId: string, file: string) =>
  download(`/admin/areas/${areaId}/export?file=${file}`, `${file}.csv`);
export const downloadTemplate = (areaId: string, file: string) =>
  download(
    `/admin/areas/${areaId}/templates?file=${file}`,
    file === 'readme' ? 'README.txt' : `${file}-template.csv`,
  );

export const getTownInterest = () => request(admin('/town-interest'));

// `area` is the town scope (`?area=<id>` / `unassigned`) shared by every page.
const qs = (params: Record<string, string | number | undefined>): string => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') s.set(k, String(v));
  const out = s.toString();
  return out ? `?${out}` : '';
};
export const getFunnel = (area = '') => request(admin(`/analytics/funnel${qs({ area })}`));
export const getDriverStats = (days = 30, area = '') =>
  request(admin(`/analytics/drivers${qs({ days, area })}`));
export const getAreas = (days = 30, area = '') =>
  request(admin(`/analytics/areas${qs({ days, area })}`));
