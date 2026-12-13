import { useEffect, useId, useState, type FormEvent } from 'react';
import { Loader2Icon, PlusIcon, SaveIcon } from 'lucide-react';
import { toast } from '@/components/ui/toast';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api } from '@/lib/api';
import { DAY_FULL_NAMES } from '@/lib/format';
import type { Device, Schedule } from '@/lib/types';

interface ScheduleDialogProps {
  open: boolean;
  schedule: Schedule | null;
  devices: Device[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

export function ScheduleDialog({
  open,
  schedule,
  devices,
  onOpenChange,
  onSaved,
}: ScheduleDialogProps) {
  const formId = useId();
  const [deviceId, setDeviceId] = useState('');
  const [time, setTime] = useState('08:00');
  const [label, setLabel] = useState('');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const editing = schedule !== null;

  useEffect(() => {
    if (!open) return;
    setFeedback('');
    if (schedule) {
      setDeviceId(String(schedule.device_id));
      setTime(schedule.time);
      setLabel(schedule.label ?? '');
      setDays(schedule.days);
      setEnabled(schedule.enabled);
    } else {
      setDeviceId(devices[0] ? String(devices[0].id) : '');
      setTime('08:00');
      setLabel('');
      setDays([1, 2, 3, 4, 5]);
      setEnabled(true);
    }
  }, [devices, open, schedule]);

  function toggleDay(day: number, checked: boolean) {
    setDays((previous) =>
      checked ? [...previous, day].sort((a, b) => a - b) : previous.filter((value) => value !== day)
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback('');
    if (days.length === 0) {
      setFeedback('Sélectionnez au moins un jour.');
      return;
    }
    if (!editing && !deviceId) {
      setFeedback('Sélectionnez un appareil.');
      return;
    }
    setSaving(true);
    try {
      const payload = { time, days, label: label.trim(), enabled };
      if (schedule) {
        await api.updateSchedule(schedule.id, payload);
      } else {
        await api.createSchedule(Number(deviceId), payload);
      }
      toast.success(schedule ? 'Planification modifiée' : 'Planification ajoutée');
      onSaved();
      onOpenChange(false);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Erreur d’enregistrement');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? 'Modifier la planification' : 'Nouveau réveil planifié'}
          </DialogTitle>
          <DialogDescription>
            Les heures suivent le fuseau du serveur. Les réveils manqués pendant un arrêt ne sont
            pas rattrapés.
          </DialogDescription>
        </DialogHeader>

        <form id={formId} onSubmit={handleSubmit} className="grid gap-4">
          <p role="status" aria-live="polite" className="text-destructive min-h-5 text-sm">
            {feedback}
          </p>

          <div className="grid gap-2">
            <Label htmlFor={`${formId}-device`}>Appareil</Label>
            {editing ? (
              <Input
                id={`${formId}-device`}
                value={schedule?.device_name ?? ''}
                disabled
                className="h-10"
              />
            ) : (
              <Select value={deviceId} onValueChange={setDeviceId}>
                <SelectTrigger id={`${formId}-device`} className="h-10 w-full">
                  <SelectValue placeholder="Sélectionnez un appareil" />
                </SelectTrigger>
                <SelectContent>
                  {devices.map((device) => (
                    <SelectItem key={device.id} value={String(device.id)}>
                      {device.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`${formId}-time`}>Heure</Label>
            <Input
              id={`${formId}-time`}
              type="time"
              step={60}
              value={time}
              onChange={(event) => setTime(event.target.value)}
              required
              className="h-10"
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`${formId}-label`}>Libellé (facultatif)</Label>
            <Input
              id={`${formId}-label`}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={60}
              className="h-10"
            />
          </div>

          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Jours de la semaine</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                <div key={day} className="flex items-center gap-2">
                  <Checkbox
                    id={`${formId}-day-${day}`}
                    checked={days.includes(day)}
                    onCheckedChange={(checked) => toggleDay(day, checked === true)}
                  />
                  <Label htmlFor={`${formId}-day-${day}`} className="font-normal">
                    {DAY_FULL_NAMES[day]}
                  </Label>
                </div>
              ))}
            </div>
          </fieldset>

          {editing && (
            <div className="flex items-center gap-2">
              <Checkbox
                id={`${formId}-enabled`}
                checked={enabled}
                onCheckedChange={(checked) => setEnabled(checked === true)}
              />
              <Label htmlFor={`${formId}-enabled`} className="font-normal">
                Planification activée
              </Label>
            </div>
          )}
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button type="submit" form={formId} disabled={saving}>
            {saving ? (
              <Loader2Icon aria-hidden="true" className="animate-spin" />
            ) : editing ? (
              <SaveIcon aria-hidden="true" />
            ) : (
              <PlusIcon aria-hidden="true" />
            )}
            {editing ? 'Enregistrer' : 'Ajouter'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
