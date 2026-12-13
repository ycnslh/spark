import { useEffect, useState } from 'react';
import {
  CheckCircle2Icon,
  CircleIcon,
  HistoryIcon,
  KeyRoundIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  PencilIcon,
  PowerIcon,
  RefreshCwIcon,
  Trash2Icon,
  XCircleIcon,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { api } from '@/lib/api';
import { deviceHost, formatDate, formatMac } from '@/lib/format';
import type { Device, HistoryEntry } from '@/lib/types';
import type { WakeState } from '@/hooks/use-live-status';

interface DeviceCardProps {
  device: Device;
  status: boolean | null | undefined;
  wakeState: WakeState | undefined;
  onWake: (device: Device) => void;
  onEdit: (device: Device) => void;
  onDelete: (device: Device) => void;
  onTokens: (device: Device) => void;
  onRefreshStatus: (device: Device) => Promise<void>;
}

const WAKE_LABELS: Record<WakeState, string> = {
  sending: 'Envoi du réveil en cours…',
  sent: 'Réveil envoyé — en attente de confirmation…',
  confirmed: 'Réveil confirmé — appareil en ligne.',
  timeout: 'Délai de confirmation dépassé.',
  failed: 'Échec de l’envoi du réveil.',
};

export function DeviceCard({
  device,
  status,
  wakeState,
  onWake,
  onEdit,
  onDelete,
  onTokens,
  onRefreshStatus,
}: DeviceCardProps) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const hasHost = Boolean(deviceHost(device));
  const statusText =
    status === true ? 'En ligne' : status === false ? 'Hors ligne' : 'État inconnu';
  const dotClass =
    status === true
      ? 'bg-primary ring-primary/25 ring-2'
      : status === false
        ? 'bg-muted-foreground'
        : 'bg-muted-foreground/50';
  const wakeActive = wakeState === 'sending' || wakeState === 'sent' || wakeState === 'confirmed';

  async function refreshStatus() {
    setRefreshing(true);
    try {
      await onRefreshStatus(device);
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="pr-10 text-lg">
          <span className="line-clamp-2">{device.name}</span>
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" className="gap-1.5">
            <span aria-hidden="true" className={`size-2 rounded-full ${dotClass}`} />
            {statusText}
          </Badge>
          {device.tags.map((tag) => (
            <Badge key={tag.id} variant="secondary">
              {tag.name}
            </Badge>
          ))}
        </CardDescription>
        <CardAction>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Actions pour ${device.name}`}>
                <MoreHorizontalIcon aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={() => onEdit(device)}>
                <PencilIcon aria-hidden="true" /> Modifier
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onTokens(device)}>
                <KeyRoundIcon aria-hidden="true" /> Liens de réveil
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => onDelete(device)}>
                <Trash2Icon aria-hidden="true" /> Supprimer
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardAction>
      </CardHeader>

      <CardContent className="grid gap-2 text-sm">
        <p className="text-muted-foreground font-mono text-xs">{formatMac(device.mac)}</p>
        {device.ip && <p className="text-muted-foreground">IP : {device.ip}</p>}
        {device.host && !device.ip && <p className="text-muted-foreground">Host : {device.host}</p>}
        {device.description && <p className="text-pretty">{device.description}</p>}
        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className={`flex min-h-5 items-center gap-2 text-xs ${
            wakeState === 'failed'
              ? 'text-destructive'
              : wakeActive
                ? 'text-wake'
                : 'text-muted-foreground'
          }`}
        >
          {wakeActive && (
            <span aria-hidden="true" className="relative flex size-2 shrink-0">
              {wakeState === 'sending' && (
                <span className="bg-wake/60 absolute inline-flex size-full animate-ping rounded-full motion-reduce:hidden" />
              )}
              <span className="bg-wake relative inline-flex size-2 rounded-full" />
            </span>
          )}
          <span>
            {wakeState
              ? wakeState === 'sent' && !hasHost
                ? 'Réveil envoyé — aucune adresse de confirmation configurée.'
                : WAKE_LABELS[wakeState]
              : ''}
          </span>
        </p>
      </CardContent>

      <CardFooter className="flex-col gap-2">
        <Button
          type="button"
          size="lg"
          variant="wake"
          className="w-full"
          onClick={() => onWake(device)}
          disabled={wakeState === 'sending'}
          aria-label={`Réveiller ${device.name}`}
        >
          {wakeState === 'sending' ? (
            <Loader2Icon aria-hidden="true" className="animate-spin" />
          ) : (
            <PowerIcon aria-hidden="true" />
          )}
          Réveiller
        </Button>
        <div className="flex w-full gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => void refreshStatus()}
            disabled={refreshing}
            aria-label={`Actualiser le statut de ${device.name}`}
          >
            {refreshing ? (
              <Loader2Icon aria-hidden="true" className="animate-spin" />
            ) : (
              <RefreshCwIcon aria-hidden="true" />
            )}
            Statut
          </Button>
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => setHistoryOpen((open) => !open)}
            aria-expanded={historyOpen}
            aria-controls={`history-${device.id}`}
          >
            <HistoryIcon aria-hidden="true" /> Historique
          </Button>
        </div>
      </CardFooter>

      <Collapsible open={historyOpen} onOpenChange={setHistoryOpen}>
        <CollapsibleContent id={`history-${device.id}`} className="px-4 pb-4">
          {historyOpen && <HistoryList deviceId={device.id} />}
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

function HistoryList({ deviceId }: { deviceId: number }) {
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getHistory(deviceId, 10)
      .then((data) => active && setEntries(data))
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : 'Erreur'));
    return () => {
      active = false;
    };
  }, [deviceId]);

  if (error) return <p className="text-destructive text-sm">{error}</p>;
  if (entries === null) {
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <Loader2Icon aria-hidden="true" className="animate-spin" /> Chargement de l’historique…
      </p>
    );
  }
  if (entries.length === 0) {
    return <p className="text-muted-foreground text-sm">Aucun réveil enregistré.</p>;
  }

  return (
    <div className="grid gap-2">
      <h3 className="text-sm font-medium">Derniers réveils</h3>
      <ul className="grid gap-1.5">
        {entries.map((entry) => {
          const confirmed =
            entry.ping_confirmed === 1
              ? entry.confirmed_at
                ? ` · en ligne en ${Math.max(
                    0,
                    Math.round(
                      (new Date(entry.confirmed_at.replace(' ', 'T') + 'Z').getTime() -
                        new Date(entry.triggered_at.replace(' ', 'T') + 'Z').getTime()) /
                        1000
                    )
                  )} s`
                : ' · en ligne'
              : entry.ping_confirmed === 0
                ? ' · pas de réponse'
                : '';
          return (
            <li key={entry.id} className="flex items-start gap-2 text-sm">
              {entry.success ? (
                <CheckCircle2Icon
                  aria-hidden="true"
                  className="text-primary mt-0.5 size-4 shrink-0"
                />
              ) : (
                <XCircleIcon
                  aria-hidden="true"
                  className="text-destructive mt-0.5 size-4 shrink-0"
                />
              )}
              <span className="text-muted-foreground">
                {formatDate(entry.triggered_at)}
                {confirmed}
                {entry.triggered_by?.startsWith('token:') && ' · via un token'}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-muted-foreground flex items-center gap-1 text-xs">
        <CircleIcon aria-hidden="true" className="size-2 fill-current" /> Les 10 derniers envois.
      </p>
    </div>
  );
}
