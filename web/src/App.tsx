import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClockIcon,
  PlusIcon,
  SearchIcon,
  ServerIcon,
  WifiIcon,
  WifiOffIcon,
  ZapIcon,
} from 'lucide-react';
import { toast } from '@/components/ui/toast';

import { DeviceCard } from '@/components/device-card';
import { DeviceDialog } from '@/components/device-dialog';
import { ScheduleDialog } from '@/components/schedule-dialog';
import { ScheduleSection } from '@/components/schedule-section';
import { SettingsSection } from '@/components/settings-section';
import { ShortcutsSection } from '@/components/shortcuts-section';
import { ThemeToggle } from '@/components/theme-toggle';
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
  connecting: 'Connexion au serveur…',
  live: 'Statuts en direct · connecté',
  polling: 'Actualisation automatique toutes les 30 s',
  offline: 'Connexion interrompue · nouvelle tentative automatique',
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

  const onlineCount = devices.filter((device) => statuses.get(device.id) === true).length;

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
    <div className="bg-background min-h-svh">
      <header className="bg-background/90 supports-backdrop-filter:bg-background/70 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 px-4 py-3 sm:grid-cols-[auto_1fr_auto]">
          <a href="/" className="col-start-1 row-start-1 flex items-center gap-2.5 rounded-md">
            <img src="/favicon.svg" width={34} height={34} alt="" className="size-[34px]" />
            <span className="flex flex-col leading-none">
              <span className="text-lg font-bold tracking-tight italic">Spark</span>
              <span className="text-muted-foreground mt-1 hidden text-[10px] font-medium tracking-[0.22em] uppercase sm:inline">
                Network wake systems
              </span>
            </span>
          </a>
          <div className="col-start-2 row-start-1 sm:col-start-3">
            <ThemeToggle />
          </div>
          <nav
            aria-label="Navigation principale"
            className="text-muted-foreground col-span-2 row-start-2 grid grid-cols-2 gap-x-2 gap-y-0.5 text-sm sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:flex sm:justify-end sm:gap-1"
          >
            {[
              ['#appareils', 'Appareils'],
              ['#planification', 'Planification'],
              ['#raccourcis', 'Raccourcis'],
              ['#reglages', 'Réglages'],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 rounded-md px-2.5 py-1.5 font-medium whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:outline-none"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-6xl px-4 pb-16">
        <section className="py-6 sm:py-10" aria-labelledby="hero-heading">
          <p className="text-primary text-[11px] font-semibold tracking-[0.28em] uppercase">
            Network wake systems
          </p>
          <h1
            id="hero-heading"
            className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-balance sm:text-5xl"
          >
            Réveillez votre réseau.
          </h1>
          <p className="text-muted-foreground mt-2 max-w-xl text-sm sm:mt-3 sm:text-base">
            Wake-on-LAN, planifications et état des appareils, depuis un seul écran.
          </p>
          <p
            role="status"
            aria-live="polite"
            className="bg-card mt-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm"
          >
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${
                connection === 'live'
                  ? 'bg-primary'
                  : connection === 'offline'
                    ? 'bg-destructive'
                    : 'bg-wake animate-pulse motion-reduce:animate-none'
              }`}
            />
            {CONNECTION_LABELS[connection]}
          </p>
          <dl className="mt-5 grid max-w-lg grid-cols-3 gap-2 sm:mt-6 sm:gap-3">
            <Stat
              icon={<ServerIcon aria-hidden="true" />}
              label="Appareils"
              value={devices.length}
            />
            <Stat icon={<WifiIcon aria-hidden="true" />} label="En ligne" value={onlineCount} />
            <Stat
              icon={<CalendarClockIcon aria-hidden="true" />}
              label="Planifications"
              value={schedules.length}
            />
          </dl>
        </section>

        <section id="appareils" aria-labelledby="devices-heading" className="scroll-mt-24">
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-primary text-xs font-medium tracking-widest uppercase">
                Tableau de bord
              </p>
              <h2
                id="devices-heading"
                className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight"
              >
                Mes appareils
                <Badge variant="secondary">{devices.length}</Badge>
              </h2>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <SearchIcon
                  aria-hidden="true"
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                />
                <Input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Rechercher un appareil…"
                  aria-label="Rechercher un appareil"
                  autoComplete="off"
                  className="h-10 pl-9"
                />
              </div>
              <Select value={tagFilter} onValueChange={setTagFilter}>
                <SelectTrigger className="h-10 w-full sm:w-48" aria-label="Filtrer par tag">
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
              <Button type="button" className="h-10" onClick={openNewDevice}>
                <PlusIcon aria-hidden="true" /> Ajouter un appareil
              </Button>
            </div>
            <p className="sr-only" role="status" aria-live="polite">
              {filteredDevices.length} appareil(s) affiché(s).
            </p>
          </div>

          {loading ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((index) => (
                <Card key={index}>
                  <CardContent className="grid gap-3 py-4">
                    <Skeleton className="h-5 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-16 w-full" />
                    <Skeleton className="h-10 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : error && devices.length === 0 ? (
            <Card className="mt-5">
              <CardContent className="grid justify-items-center gap-3 py-8 text-center">
                <WifiOffIcon aria-hidden="true" className="text-muted-foreground size-8" />
                <p className="text-muted-foreground text-sm">{error}</p>
                <Button type="button" variant="outline" onClick={() => void refreshAll()}>
                  Réessayer
                </Button>
              </CardContent>
            </Card>
          ) : filteredDevices.length === 0 ? (
            <Card className="mt-5">
              <CardContent className="grid justify-items-center gap-3 py-8 text-center">
                <ServerIcon aria-hidden="true" className="text-muted-foreground size-8" />
                <p className="text-muted-foreground text-sm">
                  {devices.length === 0
                    ? 'Aucun appareil. Ajoutez votre premier appareil.'
                    : 'Aucun résultat pour cette recherche.'}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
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

        <div className="my-12 border-t" />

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

        <div className="my-12 border-t" />

        <ShortcutsSection devices={devices} secrets={secrets} onDismiss={dismissSecret} />

        <div className="my-12 border-t" />

        <SettingsSection tags={tags} onTagsChanged={refreshAll} onDataChanged={refreshAll} />

        <footer className="text-muted-foreground mt-16 flex flex-col gap-2 border-t pt-6 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2">
            <ZapIcon aria-hidden="true" className="text-wake size-4" />
            Spark · Network wake systems.
          </p>
          <a href="#main-content" className="hover:text-foreground underline underline-offset-4">
            Retour en haut
          </a>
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

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="bg-card rounded-xl border p-2.5 sm:p-3">
      <dt className="text-muted-foreground flex items-center gap-1.5 text-xs">
        {icon}
        {label}
      </dt>
      <dd className="mt-1 text-lg font-semibold sm:text-xl">{value}</dd>
    </div>
  );
}
