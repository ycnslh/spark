import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '@/lib/api';

export type WakeState = 'sending' | 'sent' | 'confirmed' | 'timeout' | 'failed';
export type ConnectionState = 'connecting' | 'live' | 'polling' | 'offline';

interface LiveStatus {
  statuses: Map<number, boolean | null>;
  wakeStates: Map<number, WakeState>;
  connection: ConnectionState;
  setStatus: (id: number, online: boolean | null) => void;
  setWakeState: (id: number, state: WakeState) => void;
  clearWakeState: (id: number) => void;
}

export function useLiveStatus(onRemove: (id: number) => void): LiveStatus {
  const [statuses, setStatuses] = useState<Map<number, boolean | null>>(new Map());
  const [wakeStates, setWakeStates] = useState<Map<number, WakeState>>(new Map());
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const onRemoveRef = useRef(onRemove);

  useEffect(() => {
    onRemoveRef.current = onRemove;
  }, [onRemove]);

  useEffect(() => {
    let disposed = false;
    let source: EventSource | null = null;
    let retry: number | undefined;
    let poll: number | undefined;

    const applyStatus = (id: number, online: boolean | null) => {
      setStatuses((previous) => {
        const next = new Map(previous);
        next.set(id, online);
        return next;
      });
    };

    const applySnapshot = (entries: { id: number; online: boolean | null }[]) => {
      setStatuses((previous) => {
        // Le snapshot initial du poller peut être vide avant sa première sonde :
        // ne pas effacer un statut déjà obtenu via /api/status.
        if (entries.length === 0 && previous.size > 0) return previous;
        return new Map(entries.map((entry) => [entry.id, entry.online]));
      });
    };

    const stopPolling = () => {
      if (poll !== undefined) {
        window.clearInterval(poll);
        poll = undefined;
      }
    };

    const pollStatus = async () => {
      try {
        const entries = await api.getStatus();
        if (!disposed) {
          applySnapshot(entries);
          setConnection((current) => (current === 'live' ? current : 'polling'));
        }
      } catch {
        if (!disposed) setConnection('offline');
      }
    };

    const startPolling = () => {
      if (disposed || poll !== undefined) return;
      poll = window.setInterval(() => void pollStatus(), 30_000);
      void pollStatus();
    };

    const connect = () => {
      if (disposed || !('EventSource' in window)) {
        startPolling();
        return;
      }
      source?.close();
      source = new EventSource('/api/events');

      source.addEventListener('snapshot', (event) => {
        const entries = JSON.parse((event as MessageEvent<string>).data) as {
          id: number;
          online: boolean | null;
        }[];
        applySnapshot(entries);
        setConnection('live');
        stopPolling();
      });

      source.addEventListener('status', (event) => {
        const entry = JSON.parse((event as MessageEvent<string>).data) as {
          id: number;
          online: boolean | null;
        };
        applyStatus(entry.id, entry.online);
      });

      source.addEventListener('wake', (event) => {
        const payload = JSON.parse((event as MessageEvent<string>).data) as {
          deviceId: number;
          state: WakeState;
        };
        setWakeStates((previous) => new Map(previous).set(payload.deviceId, payload.state));
        if (payload.state === 'confirmed') applyStatus(payload.deviceId, true);
      });

      source.addEventListener('remove', (event) => {
        const { id } = JSON.parse((event as MessageEvent<string>).data) as { id: number };
        setStatuses((previous) => {
          const next = new Map(previous);
          next.delete(id);
          return next;
        });
        setWakeStates((previous) => {
          const next = new Map(previous);
          next.delete(id);
          return next;
        });
        onRemoveRef.current(id);
      });

      source.addEventListener('open', () => setConnection('live'));

      source.addEventListener('error', () => {
        if (disposed) return;
        setConnection('polling');
        startPolling();
        if (source?.readyState === EventSource.CLOSED) {
          source = null;
          window.clearTimeout(retry);
          retry = window.setTimeout(connect, 5_000);
        }
      });
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        source?.close();
        source = null;
        stopPolling();
        return;
      }
      void pollStatus();
      connect();
    };

    connect();
    // Premier relevé immédiat, même quand SSE est disponible.
    void pollStatus();
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      disposed = true;
      source?.close();
      window.clearTimeout(retry);
      stopPolling();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const setStatus = useCallback((id: number, online: boolean | null) => {
    setStatuses((previous) => new Map(previous).set(id, online));
  }, []);

  const setWakeState = useCallback((id: number, state: WakeState) => {
    setWakeStates((previous) => new Map(previous).set(id, state));
  }, []);

  const clearWakeState = useCallback((id: number) => {
    setWakeStates((previous) => {
      const next = new Map(previous);
      next.delete(id);
      return next;
    });
  }, []);

  return { statuses, wakeStates, connection, setStatus, setWakeState, clearWakeState };
}
