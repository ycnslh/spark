import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpIcon, PlusIcon, SearchIcon, ServerIcon, WifiOffIcon } from 'lucide-react';
import { toast } from '@/components/ui/toast';

import { BrandBanner } from '@/components/brand-banner';
import { DeviceCard } from '@/components/device-card';
import { DeviceDialog } from '@/components/device-dialog';
import { ScheduleDialog } from '@/components/schedule-dialog';
import { ScheduleSection } from '@/components/schedule-section';
import { SettingsSection } from '@/components/settings-section';
import { ShortcutsSection } from '@/components/shortcuts-section';
import { TokenDialog } from '@/components/token-dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster } from '@/components/ui/toast';
import { useLiveStatus, type ConnectionState } from '@/hooks/use-live-status';
import { api } from '@/lib/api';
import type { CreatedToken, Device, Schedule, Tag } from '@/lib/types';

const CONNECTION_LABELS: Record<ConnectionState, string> = {
  connecting: 'Connexion…',
  live: 'Connecté',
  polling: 'Actualisation automatique',
  offline: 'Connexion interrompue',
};

const CONNECTION_DOTS: Record<ConnectionState, string> = {
  connecting: 'bg-muted-foreground animate-pulse motion-reduce:animate-none',
  live: 'bg-primary',
  polling: 'bg-muted-foreground',
  offline: 'bg-destructive',
};

export default function App() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [schedulesLoading, setSchedulesLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('all');
  const [secrets, setSecrets] = useState<Map<number, CreatedToken>>(new Map());

  const [deviceDialogOpen, setDeviceDialogOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<Schedule | null>(null);
  const [tokenDevice, setTokenDevice] = useState<Device | null>(null);
  const [deleteDevice, setDeleteDevice] = useState<Device | null>(null);
  const [deleteSchedule, setDeleteSchedule] = useState<Schedule | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refreshSchedules = useCallback(async () => {
    try {
      const [nextSchedules, state] = await Promise.all([
        api.listSchedules(),
        api.getScheduleState(),
      ]);
      setSchedules(nextSchedules);
      setPaused(state.paused);
    } catch {
      /* Le reste de l’interface reste utilisable sans les planifications. */
    } finally {
      setSchedulesLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setError('');
    try {
      const [nextDevices, nextTags] = await Promise.all([api.listDevices(), api.listTags()]);
      setDevices(nextDevices);
      setTags(nextTags);
      await refreshSchedules();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les appareils. Vérifiez la connexion au serveur.'
      );
    } finally {
      setLoading(false);
    }
  }, [refreshSchedules]);

  const handleRemove = useCallback(
    (id: number) => {
      setDevices((previous) => previous.filter((device) => device.id !== id));
      setSecrets((previous) => {
        const next = new Map(previous);
        next.delete(id);
        return next;
      });
      void refreshSchedules();
    },
    [refreshSchedules]
  );

  const { statuses, wakeStates, connection, setStatus, setWakeState, clearWakeState } =
    useLiveStatus(handleRemove);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    const timer = window.setInterval(() => void refreshSchedules(), 30_000);
    return () => window.clearInterval(timer);
  }, [refreshSchedules]);

  useEffect(() => {
    if (tagFilter !== 'all' && !tags.some((tag) => String(tag.id) === tagFilter)) {
      setTagFilter('all');
    }
  }, [tagFilter, tags]);

  const filteredDevices = useMemo(() => {
    const query = search.trim().toLowerCase();
    return devices.filter((device) => {
      const matchesTag =
        tagFilter === 'all' || device.tags.some((tag) => String(tag.id) === tagFilter);
      if (!matchesTag) return false;
      if (!query) return true;
      return [
        device.name,
        device.mac,
        device.ip ?? '',
        device.host ?? '',
        device.description ?? '',
        ...device.tags.map((tag) => tag.name),
      ]
        .join(' ')
        .toLowerCase()
        .includes(query);
    });
  }, [devices, search, tagFilter]);

  async function handleWake(device: Device) {
    setWakeState(device.id, 'sending');
    try {
      await api.wakeDevice(device.mac);
      setWakeState(device.id, 'sent');
      toast.success(`Réveil envoyé à ${device.name}`);
      window.setTimeout(() => clearWakeState(device.id), 90_000);
    } catch (err) {
      setWakeState(device.id, 'failed');
      toast.error(err instanceof Error ? err.message : 'Erreur lors du réveil');
      window.setTimeout(() => clearWakeState(device.id), 6_000);
    }
  }

  async function handleRefreshStatus(device: Device) {
    try {
      const result = await api.refreshStatus(device.id);
      setStatus(device.id, result.online);
    } catch {
      toast.error('Erreur de vérification du statut');
    }
  }

  async function confirmDeleteDevice() {
    if (!deleteDevice) return;
    setDeleting(true);
    try {
      await api.deleteDevice(deleteDevice.mac);
      toast.success('Appareil supprimé');
      setDeleteDevice(null);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur de suppression');
    } finally {
      setDeleting(false);
    }
  }

  async function handleTogglePause(next: boolean) {
    try {
      const state = await api.setSchedulePaused(next);
      setPaused(state.paused);
      toast.success(next ? 'Réveils planifiés en pause' : 'Réveils planifiés repris');
      await refreshSchedules();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur de mise à jour de la pause');
    }
  }

  async function handleToggleSchedule(schedule: Schedule, enabled: boolean) {
    try {
      await api.updateSchedule(schedule.id, { enabled });
      await refreshSchedules();
      toast.success(enabled ? 'Planification activée' : 'Planification désactivée');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur de mise à jour');
    }
  }

  async function confirmDeleteSchedule() {
    if (!deleteSchedule) return;
    setDeleting(true);
    try {
      await api.deleteSchedule(deleteSchedule.id);
      setDeleteSchedule(null);
      toast.success('Planification supprimée');
      await refreshSchedules();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur de suppression');
    } finally {
      setDeleting(false);
    }
  }

  function openNewDevice() {
    setEditingDevice(null);
    setDeviceDialogOpen(true);
  }

  function openEditDevice(device: Device) {
    setEditingDevice(device);
    setDeviceDialogOpen(true);
  }

  function openNewSchedule() {
    if (devices.length === 0) {
      toast.error('Ajoutez d’abord un appareil.');
      return;
    }
    setEditingSchedule(null);
    setScheduleDialogOpen(true);
  }

  function openEditSchedule(schedule: Schedule) {
    setEditingSchedule(schedule);
    setScheduleDialogOpen(true);
  }

  function handleTokenCreated(deviceId: number, token: CreatedToken) {
    setSecrets((previous) => new Map(previous).set(deviceId, token));
  }

  function dismissSecret(deviceId: number) {
    setSecrets((previous) => {
      const next = new Map(previous);
      next.delete(deviceId);
      return next;
    });
  }

  return (
    <div id="top" className="bg-background min-h-svh">
      <BrandBanner />

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pb-14">
        <h1 className="sr-only">Spark</h1>
        <section aria-labelledby="devices-heading" className="pt-5 sm:pt-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <h2
                id="devices-heading"
                className="flex items-center gap-2 text-2xl font-semibold tracking-tight"
              >
                Appareils
                <Badge variant="secondary">{devices.length}</Badge>
              </h2>
              <ConnectionIndicator connection={connection} />
            </div>
            <Button
              type="button"
              size="lg"
              onClick={openNewDevice}
              aria-label="Ajouter un appareil"
            >
              <PlusIcon aria-hidden="true" />
              <span className="hidden sm:inline">Ajouter</span>
            </Button>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <SearchIcon
                aria-hidden="true"
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
              />
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher"
                aria-label="Rechercher un appareil"
                autoComplete="off"
                className="h-11 pl-9"
              />
            </div>
            <Select value={tagFilter} onValueChange={setTagFilter}>
              <SelectTrigger className="h-11 w-full sm:w-48" aria-label="Filtrer par tag">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les tags</SelectItem>
                {tags.map((tag) => (
                  <SelectItem key={tag.id} value={String(tag.id)}>
                    {tag.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="sr-only" role="status" aria-live="polite">
            {filteredDevices.length} appareil(s) affiché(s).
          </p>

          {loading ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((index) => (
                <Card key={index} size="sm">
                  <CardContent className="grid gap-3 py-1">
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-11 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : error && devices.length === 0 ? (
            <div className="mt-6 flex flex-col items-center gap-3 py-10 text-center">
              <WifiOffIcon aria-hidden="true" className="text-muted-foreground size-8" />
              <div>
                <p className="font-medium">Serveur injoignable</p>
                <p className="sr-only">{error}</p>
              </div>
              <Button type="button" variant="outline" onClick={() => void refreshAll()}>
                Réessayer
              </Button>
            </div>
          ) : filteredDevices.length === 0 ? (
            <div className="mt-6 flex flex-col items-center gap-3 py-10 text-center">
              <ServerIcon aria-hidden="true" className="text-muted-foreground size-8" />
              <p className="text-muted-foreground text-sm">
                {devices.length === 0 ? 'Aucun appareil' : 'Aucun résultat'}
              </p>
            </div>
          ) : (
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredDevices.map((device) => (
                <DeviceCard
                  key={device.id}
                  device={device}
                  status={statuses.get(device.id)}
                  wakeState={wakeStates.get(device.id)}
                  onWake={(item) => void handleWake(item)}
                  onEdit={openEditDevice}
                  onDelete={setDeleteDevice}
                  onTokens={setTokenDevice}
                  onRefreshStatus={handleRefreshStatus}
                />
              ))}
            </div>
          )}
        </section>

        <div className="mt-12 flex flex-col gap-12 sm:mt-16 sm:gap-16">
          <ScheduleSection
            schedules={schedules}
            paused={paused}
            loading={schedulesLoading}
            onAdd={openNewSchedule}
            onEdit={openEditSchedule}
            onDelete={setDeleteSchedule}
            onToggle={handleToggleSchedule}
            onTogglePause={handleTogglePause}
          />

          <ShortcutsSection devices={devices} secrets={secrets} onDismiss={dismissSecret} />

          <SettingsSection tags={tags} onTagsChanged={refreshAll} onDataChanged={refreshAll} />
        </div>

        <footer className="mt-12 flex justify-center">
          <Button asChild variant="ghost" size="icon-lg">
            <a href="#top" aria-label="Retour en haut" title="Retour en haut">
              <ArrowUpIcon aria-hidden="true" />
            </a>
          </Button>
        </footer>
      </main>

      <DeviceDialog
        open={deviceDialogOpen}
        device={editingDevice}
        tags={tags}
        onOpenChange={setDeviceDialogOpen}
        onSaved={() => void refreshAll()}
      />

      <ScheduleDialog
        open={scheduleDialogOpen}
        schedule={editingSchedule}
        devices={devices}
        onOpenChange={setScheduleDialogOpen}
        onSaved={() => void refreshSchedules()}
      />

      <TokenDialog
        open={tokenDevice !== null}
        device={tokenDevice}
        secret={tokenDevice ? (secrets.get(tokenDevice.id) ?? null) : null}
        onOpenChange={(open) => !open && setTokenDevice(null)}
        onCreated={handleTokenCreated}
        onDismiss={dismissSecret}
      />

      <AlertDialog open={deleteDevice !== null} onOpenChange={() => setDeleteDevice(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cet appareil ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {deleteDevice?.name} » et son historique seront supprimés. Les tokens associés
              seront révoqués. Cette action est définitive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDeleteDevice();
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteSchedule !== null} onOpenChange={() => setDeleteSchedule(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette planification ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le réveil planifié de « {deleteSchedule?.device_name} » à {deleteSchedule?.time} sera
              supprimé.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDeleteSchedule();
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Toaster />
    </div>
  );
}

function ConnectionIndicator({ connection }: { connection: ConnectionState }) {
  return (
    <span
      role="status"
      aria-live="polite"
      title={CONNECTION_LABELS[connection]}
      className="inline-flex items-center"
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${CONNECTION_DOTS[connection]}`} />
      <span className="sr-only">{CONNECTION_LABELS[connection]}</span>
    </span>
  );
}
