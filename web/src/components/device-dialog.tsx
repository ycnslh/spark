import { useEffect, useId, useState, type FormEvent } from 'react';
import { ChevronDownIcon, Loader2Icon, PlusIcon, SaveIcon } from 'lucide-react';
import { toast } from '@/components/ui/toast';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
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
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import type { Device, Tag } from '@/lib/types';

interface DeviceDialogProps {
  open: boolean;
  device: Device | null;
  tags: Tag[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

interface FormState {
  name: string;
  mac: string;
  ip: string;
  description: string;
  host: string;
  broadcast: string;
  probePort: string;
  tagIds: number[];
}

const EMPTY_FORM: FormState = {
  name: '',
  mac: '',
  ip: '',
  description: '',
  host: '',
  broadcast: '',
  probePort: '',
  tagIds: [],
};

export function DeviceDialog({ open, device, tags, onOpenChange, onSaved }: DeviceDialogProps) {
  const formId = useId();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const editing = device !== null;

  useEffect(() => {
    if (!open) return;
    setFeedback('');
    setAdvancedOpen(false);
    setForm(
      device
        ? {
            name: device.name,
            mac: device.mac,
            ip: device.ip ?? '',
            description: device.description ?? '',
            host: device.host ?? '',
            broadcast: device.broadcast ?? '',
            probePort: device.probe_port ? String(device.probe_port) : '',
            tagIds: device.tags.map((tag) => tag.id),
          }
        : EMPTY_FORM
    );
  }, [device, open]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback('');
    const payload = {
      name: form.name.trim(),
      host: form.host.trim(),
      description: form.description.trim(),
      ip: form.ip.trim(),
      broadcast: form.broadcast.trim(),
      probe_port: form.probePort === '' ? null : Number(form.probePort),
    };
    try {
      let id = device?.id;
      if (device) {
        await api.updateDevice(device.id, payload);
      } else {
        const created = await api.createDevice({ ...payload, mac: form.mac.trim() });
        id = created.device.id;
      }
      if (id !== undefined) await api.setDeviceTags(id, form.tagIds);
      toast.success(device ? 'Appareil modifié' : 'Appareil ajouté');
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
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? 'Modifier l’appareil' : 'Ajouter un appareil'}</DialogTitle>
          <DialogDescription>
            {editing
              ? 'Mettez à jour les informations et les tags de cet appareil.'
              : 'Renseignez son nom et son adresse MAC. Les autres champs sont facultatifs.'}
          </DialogDescription>
        </DialogHeader>

        <form id={formId} onSubmit={handleSubmit} className="grid gap-4">
          <p
            id={`${formId}-feedback`}
            role="status"
            aria-live="polite"
            className="text-destructive min-h-5 text-sm"
          >
            {feedback}
          </p>

          <div className="grid gap-2">
            <Label htmlFor={`${formId}-name`}>Nom</Label>
            <Input
              id={`${formId}-name`}
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              maxLength={50}
              required
              autoComplete="off"
              aria-describedby={`${formId}-feedback`}
              className="h-10"
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`${formId}-mac`}>Adresse MAC</Label>
            <Input
              id={`${formId}-mac`}
              value={form.mac}
              onChange={(event) => update('mac', event.target.value)}
              placeholder="XX:XX:XX:XX:XX:XX"
              required
              disabled={editing}
              autoComplete="off"
              aria-describedby={`${formId}-feedback ${formId}-mac-hint`}
              className="h-10 font-mono"
            />
            <p id={`${formId}-mac-hint`} className="text-muted-foreground text-xs">
              Format XX:XX:XX:XX:XX:XX ou XXXXXXXXXXXX
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`${formId}-ip`}>Adresse IP (IPv4, facultatif)</Label>
            <Input
              id={`${formId}-ip`}
              value={form.ip}
              onChange={(event) => update('ip', event.target.value)}
              placeholder="192.168.1.42"
              inputMode="decimal"
              autoComplete="off"
              aria-describedby={`${formId}-feedback ${formId}-ip-hint`}
              className="h-10"
            />
            <p id={`${formId}-ip-hint`} className="text-muted-foreground text-xs">
              Utilisée en priorité pour le statut et la confirmation du réveil.
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor={`${formId}-description`}>Description (facultatif)</Label>
            <Textarea
              id={`${formId}-description`}
              value={form.description}
              onChange={(event) => update('description', event.target.value)}
              maxLength={200}
              rows={2}
              placeholder="Note libre"
              aria-describedby={`${formId}-feedback`}
            />
          </div>

          <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
            <CollapsibleTrigger asChild>
              <Button type="button" variant="ghost" className="w-full justify-between">
                Options réseau avancées
                <ChevronDownIcon
                  aria-hidden="true"
                  className={
                    advancedOpen ? 'rotate-180 transition-transform' : 'transition-transform'
                  }
                />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="grid gap-4 pt-3">
              <div className="grid gap-2">
                <Label htmlFor={`${formId}-probe`}>Port de sonde TCP (facultatif)</Label>
                <Input
                  id={`${formId}-probe`}
                  type="number"
                  min={1}
                  max={65535}
                  step={1}
                  value={form.probePort}
                  onChange={(event) => update('probePort', event.target.value)}
                  placeholder="Ex. 3389"
                  aria-describedby={`${formId}-feedback ${formId}-probe-hint`}
                  className="h-10"
                />
                <p id={`${formId}-probe-hint`} className="text-muted-foreground text-xs">
                  Vide : sondes sur 22, 3389, 445 et 80 après le ping ICMP.
                </p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${formId}-broadcast`}>Broadcast IPv4 (facultatif)</Label>
                <Input
                  id={`${formId}-broadcast`}
                  value={form.broadcast}
                  onChange={(event) => update('broadcast', event.target.value)}
                  placeholder="192.168.1.255"
                  autoComplete="off"
                  aria-describedby={`${formId}-feedback ${formId}-broadcast-hint`}
                  className="h-10"
                />
                <p id={`${formId}-broadcast-hint`} className="text-muted-foreground text-xs">
                  Vide : réglages globaux. Renseigné : seule cette cible reçoit les paquets.
                </p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${formId}-host`}>Host de secours (facultatif)</Label>
                <Input
                  id={`${formId}-host`}
                  value={form.host}
                  onChange={(event) => update('host', event.target.value)}
                  placeholder="192.168.1.42"
                  autoComplete="off"
                  aria-describedby={`${formId}-feedback ${formId}-host-hint`}
                  className="h-10"
                />
                <p id={`${formId}-host-hint`} className="text-muted-foreground text-xs">
                  Utilisé si l’adresse IP est vide, avant l’ancienne IP en description.
                </p>
              </div>
            </CollapsibleContent>
          </Collapsible>

          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">Tags de l’appareil</legend>
            {tags.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Créez vos tags dans « Organiser et sauvegarder ».
              </p>
            ) : (
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {tags.map((tag) => (
                  <div key={tag.id} className="flex items-center gap-2">
                    <Checkbox
                      id={`${formId}-tag-${tag.id}`}
                      checked={form.tagIds.includes(tag.id)}
                      onCheckedChange={(checked) =>
                        update(
                          'tagIds',
                          checked
                            ? [...form.tagIds, tag.id]
                            : form.tagIds.filter((id) => id !== tag.id)
                        )
                      }
                    />
                    <Label htmlFor={`${formId}-tag-${tag.id}`} className="font-normal">
                      {tag.name}
                    </Label>
                  </div>
                ))}
              </div>
            )}
          </fieldset>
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
