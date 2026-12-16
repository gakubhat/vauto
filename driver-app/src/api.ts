// The only data layer: same-origin calls, the session cookie travels with them.

export interface DriverMe {
  id: string;
  name: string | null;
  phone: string;
  approval_status: string;
  preferred_language: string;
  base_lat: number | null;
  base_lng: number | null;
  base_text: string | null;
  radius_km: number;
  area_id: string | null;
}

async function request<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`/api/driver-app${path}`, {
    ...opts,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...opts?.headers },
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      message = ((await res.json()) as { error?: string }).error ?? message;
    } catch {
      /* keep statusText */
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const getMe = () => request<DriverMe>('/me');

export interface Job {
  id: string;
  trip_number: number;
  pickup_text: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  drop_text: string | null;
  town: string | null;
  distance_km: number | null;
  created_at: string;
  quote_window_closes_at: string | null;
}

export interface JobDetail extends Job {
  status: string;
  sent_at: string;
  my_quote_paise: number | null;
}

export const getJobs = () => request<Job[]>('/jobs');
export const getJob = (id: string) => request<JobDetail>(`/jobs/${id}`);

export interface DriverStats {
  jobs_completed: number;
  earned_paise: number;
  jobs_this_week: number;
  earned_this_week_paise: number;
  jobs_this_month: number;
  earned_this_month_paise: number;
  rating_avg: number;
  rating_count: number;
  subscription_until: string | null;
  helpline: string | null;
}

export const getStats = () => request<DriverStats>('/stats');

export interface LoginStart {
  code: string;
  pollToken: string;
  whatsapp: string;
  /** True when the server runs the WhatsApp emulator - the page then offers it. */
  emulator: boolean;
}

export const startLogin = () =>
  request<LoginStart>('/login/start', { method: 'POST', body: '{}' });

export type LoginStatus = { pending: true } | { pending: false };

export const pollLogin = (pollToken: string) =>
  request<LoginStatus>(`/login/status?poll=${encodeURIComponent(pollToken)}`);

export const logout = () => request<{ ok: true }>('/logout', { method: 'POST', body: '{}' });

export interface WaitingArea {
  id: string;
  name: string;
  name_kn: string | null;
  sort_order: number;
}

export interface WaitingPlace {
  id: string;
  locality_id: string | null;
  name: string;
  name_kn: string | null;
  lat: number;
  lng: number;
  sort_order: number;
}

export interface WaitingData {
  town: { id: string; name: string; name_kn: string | null } | null;
  localities: WaitingArea[];
  places: WaitingPlace[];
  waiting: { lat: number | null; lng: number | null; text: string | null };
}

export const getPlaces = () => request<WaitingData>('/places');

export const setWaitingSpot = (landmarkId: string) =>
  request<{ ok: boolean; base_lat: number; base_lng: number; base_text: string }>('/waiting-spot', {
    method: 'POST',
    body: JSON.stringify({ landmark_id: landmarkId }),
  });
