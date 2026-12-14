import { useState } from 'react';
import {
  CalendarClockIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Switch } from '@/components/ui/switch';
import { daysLabel, formatDate } from '@/lib/format';
import type { Schedule } from '@/lib/types';

interface ScheduleSectionProps {
  schedules: Schedule[];
  paused: boolean;
  loading: boolean;
  onAdd: () => void;
  onEdit: (schedule: Schedule) => void;
  onDelete: (schedule: Schedule) => void;
  onToggle: (schedule: Schedule, enabled: boolean) => Promise<void>;
  onTogglePause: (paused: boolean) => Promise<void>;
}

const STATUS_LABELS: Record<string, string> = {
  running: 'En cours',
  sent: 'Envoyé',
  failed: 'Échec',
};

export function ScheduleSection({
  schedules,
  paused,
  loading,
  onAdd,
  onEdit,
  onDelete,
  onToggle,
  onTogglePause,
}: ScheduleSectionProps) {
  const [pausing, setPausing] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  async function changePause(next: boolean) {
    setPausing(true);
    try {
      await onTogglePause(next);
    } finally {
      setPausing(false);
    }
  }

  async function changeEnabled(schedule: Schedule, next: boolean) {
    setTogglingId(schedule.id);
    try {
      await onToggle(schedule, next);
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <section aria-labelledby="schedules-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2
          id="schedules-heading"
          className="flex items-center gap-2 text-2xl font-semibold tracking-tight"
        >
          Planifications
          <Badge variant="secondary">{schedules.length}</Badge>
        </h2>
        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <div className="flex items-center gap-2">
            <Switch
              id="schedules-paused"
              checked={paused}
              onCheckedChange={(checked) => void changePause(checked)}
              disabled={pausing}
              aria-label="Mettre les planifications en pause"
            />
            <label htmlFor="schedules-paused" className="text-sm">
              Pause
            </label>
          </div>
          <Button
            type="button"
            size="lg"
            onClick={onAdd}
            disabled={loading}
            aria-label="Ajouter une planification"
          >
            <PlusIcon aria-hidden="true" />
            <span className="hidden sm:inline">Ajouter</span>
          </Button>
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {loading ? 'Chargement des planifications…' : `${schedules.length} planification(s)`}
      </p>

      {schedules.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-3 py-8 text-center">
          <CalendarClockIcon aria-hidden="true" className="text-muted-foreground size-8" />
          <p className="text-muted-foreground text-sm">Aucune planification</p>
        </div>
      ) : (
        <>
          <div className="bg-card ring-foreground/10 mt-4 hidden rounded-xl ring-1 md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Appareil</TableHead>
                  <TableHead>Heure</TableHead>
                  <TableHead>Jours</TableHead>
                  <TableHead>État</TableHead>
                  <TableHead>Dernier</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {schedules.map((schedule) => (
                  <TableRow key={schedule.id}>
                    <TableCell className="font-medium">
                      {schedule.label
                        ? `${schedule.device_name} — ${schedule.label}`
                        : schedule.device_name}
                    </TableCell>
                    <TableCell className="font-mono">{schedule.time}</TableCell>
                    <TableCell>{daysLabel(schedule.days)}</TableCell>
                    <TableCell>
                      <ScheduleState schedule={schedule} paused={paused} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {schedule.last_run_at ? formatDate(schedule.last_run_at) : 'Jamais'}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {(schedule.last_status && STATUS_LABELS[schedule.last_status]) || '—'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Switch
                          checked={schedule.enabled}
                          onCheckedChange={(checked) => void changeEnabled(schedule, checked)}
                          disabled={togglingId === schedule.id}
                          aria-label={`${schedule.enabled ? 'Désactiver' : 'Activer'} la planification de ${schedule.device_name} à ${schedule.time}`}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => onEdit(schedule)}
                          aria-label={`Modifier la planification de ${schedule.device_name} à ${schedule.time}`}
                        >
                          <PencilIcon aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => onDelete(schedule)}
                          aria-label={`Supprimer la planification de ${schedule.device_name} à ${schedule.time}`}
                        >
                          <Trash2Icon aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 grid gap-3 md:hidden">
            {schedules.map((schedule) => (
              <Card key={schedule.id} size="sm">
                <CardHeader>
                  <CardTitle className="text-base">{schedule.device_name}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-2 text-sm">
                  <p className="text-muted-foreground text-xs">
                    {schedule.label ? `${schedule.label} · ` : ''}
                    {schedule.time} · {daysLabel(schedule.days)}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <ScheduleState schedule={schedule} paused={paused} />
                    <Badge variant="outline">
                      {(schedule.last_status && STATUS_LABELS[schedule.last_status]) || '—'}
                    </Badge>
                    <span className="text-muted-foreground text-xs">
                      {schedule.last_run_at ? formatDate(schedule.last_run_at) : 'Jamais'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Switch
                      checked={schedule.enabled}
                      onCheckedChange={(checked) => void changeEnabled(schedule, checked)}
                      disabled={togglingId === schedule.id}
                      aria-label={`${schedule.enabled ? 'Désactiver' : 'Activer'} la planification de ${schedule.device_name} à ${schedule.time}`}
                    />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon-lg"
                          aria-label={`Actions pour la planification de ${schedule.device_name} à ${schedule.time}`}
                        >
                          <MoreHorizontalIcon aria-hidden="true" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => onEdit(schedule)}>
                          <PencilIcon aria-hidden="true" /> Modifier
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onSelect={() => onDelete(schedule)}>
                          <Trash2Icon aria-hidden="true" /> Supprimer
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function ScheduleState({ schedule, paused }: { schedule: Schedule; paused: boolean }) {
  if (!schedule.enabled) return <Badge variant="secondary">Désactivée</Badge>;
  if (paused) return <Badge variant="outline">En pause</Badge>;
  return <Badge variant="default">Activée</Badge>;
}
