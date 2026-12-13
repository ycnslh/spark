import type {
  CreatedToken,
  Device,
  HistoryEntry,
  ImportStats,
  Schedule,
  ScheduleInput,
  StatusEntry,
  Tag,
  TokenMeta,
} from './types';

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(
      typeof data?.message === 'string' ? data.message : `HTTP ${res.status}`
    ) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }
  return data as T;
}

function json(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}

export const api = {
  listDevices: () => request<Device[]>('/api/devices'),
  createDevice: (payload: Record<string, unknown>) =>
    request<{ success: true; device: Device }>('/api/devices', json('POST', payload)),
  updateDevice: (id: number, payload: Record<string, unknown>) =>
    request<{ success: true; device: Device }>(`/api/devices/${id}`, json('PATCH', payload)),
  deleteDevice: (mac: string) =>
    request<{ success: true }>(`/api/devices/${encodeURIComponent(mac)}`, { method: 'DELETE' }),

  listTags: () => request<Tag[]>('/api/tags'),
  createTag: (name: string, color: string) =>
    request<{ success: true; tag: Tag }>('/api/tags', json('POST', { name, color })),
  deleteTag: (id: number) => request<{ success: true }>(`/api/tags/${id}`, { method: 'DELETE' }),
  setDeviceTags: (id: number, tagIds: number[]) =>
    request<{ success: true; tags: Tag[] }>(`/api/devices/${id}/tags`, json('PUT', { tagIds })),

  listSchedules: () => request<Schedule[]>('/api/schedules'),
  createSchedule: (deviceId: number, payload: ScheduleInput) =>
    request<{ success: true; schedule: Schedule }>(
      `/api/devices/${deviceId}/schedules`,
      json('POST', payload)
    ),
  updateSchedule: (id: number, payload: Partial<ScheduleInput>) =>
    request<{ success: true; schedule: Schedule }>(`/api/schedules/${id}`, json('PATCH', payload)),
  deleteSchedule: (id: number) =>
    request<{ success: true }>(`/api/schedules/${id}`, { method: 'DELETE' }),
  getScheduleState: () => request<{ paused: boolean }>('/api/schedules/state'),
  setSchedulePaused: (paused: boolean) =>
    request<{ paused: boolean }>('/api/schedules/state', json('PUT', { paused })),

  listTokens: (deviceId: number) => request<TokenMeta[]>(`/api/devices/${deviceId}/tokens`),
  createToken: (deviceId: number, label: string) =>
    request<CreatedToken>(`/api/devices/${deviceId}/tokens`, json('POST', { label })),
  revokeToken: (deviceId: number, tokenId: number) =>
    request<{ success: true }>(`/api/devices/${deviceId}/tokens/${tokenId}`, {
      method: 'DELETE',
    }),

  wakeDevice: (mac: string) =>
    request<{ success: true; message: string }>(`/api/wake/${encodeURIComponent(mac)}`, {
      method: 'POST',
    }),
  getStatus: () => request<StatusEntry[]>('/api/status'),
  refreshStatus: (id: number) =>
    request<StatusEntry>(`/api/status/${id}/refresh`, { method: 'POST' }),
  getHistory: (id: number, limit = 20) =>
    request<HistoryEntry[]>(`/api/devices/${id}/history?limit=${limit}`),

  importData: (payload: unknown) =>
    request<{ success: true; stats: ImportStats }>('/api/import', json('POST', payload)),
};

export type Api = typeof api;
