export interface Tag {
  id: number;
  name: string;
  color: string;
}

export interface Device {
  id: number;
  name: string;
  mac: string;
  host: string | null;
  description: string | null;
  ip: string | null;
  broadcast: string | null;
  probe_port: number | null;
  tags: Tag[];
}

export interface Schedule {
  id: number;
  device_id: number;
  device_name: string;
  label: string | null;
  time: string;
  days: number[];
  enabled: boolean;
  last_run_at: string | null;
  last_status: 'running' | 'sent' | 'failed' | null;
}

export interface TokenMeta {
  id: number;
  label: string | null;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface CreatedToken {
  id: number;
  token: string;
  url: string;
  label?: string | null;
}

export interface HistoryEntry {
  id: number;
  triggered_by: string;
  triggered_at: string;
  success: number;
  ping_confirmed: number | null;
  confirmed_at: string | null;
}

export interface StatusEntry {
  id: number;
  online: boolean | null;
}

export interface ImportStats {
  devices: number;
  tags: number;
  skipped: number;
}

export interface ScheduleInput {
  time: string;
  days: number[];
  label?: string;
  enabled?: boolean;
}
