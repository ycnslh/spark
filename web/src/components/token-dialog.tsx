import { useEffect, useId, useState, type FormEvent } from 'react';
import { CopyIcon, KeyRoundIcon, Loader2Icon, Trash2Icon } from 'lucide-react';
import { toast } from '@/components/ui/toast';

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
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { api } from '@/lib/api';
import { copyToClipboard } from '@/lib/clipboard';
import { formatDate } from '@/lib/format';
import type { CreatedToken, Device, TokenMeta } from '@/lib/types';

interface TokenDialogProps {
  open: boolean;
  device: Device | null;
  secret: CreatedToken | null;
  onOpenChange: (open: boolean) => void;
  onCreated: (deviceId: number, token: CreatedToken) => void;
  onDismiss: (deviceId: number) => void;
}

export function TokenDialog({
  open,
  device,
  secret,
  onOpenChange,
  onCreated,
  onDismiss,
}: TokenDialogProps) {
  const formId = useId();
  const [label, setLabel] = useState('');
  const [tokens, setTokens] = useState<TokenMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<TokenMeta | null>(null);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    if (!open || !device) return;
    setLabel('');
    setFeedback('');
    setLoading(true);
    api
      .listTokens(device.id)
      .then(setTokens)
      .catch((error: unknown) =>
        setFeedback(error instanceof Error ? error.message : 'Erreur de chargement des tokens')
      )
      .finally(() => setLoading(false));
  }, [device, open]);

  if (!device) return null;

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!device) return;
    setCreating(true);
    setFeedback('');
    try {
      const created = await api.createToken(device.id, label.trim());
      onCreated(device.id, created);
      setLabel('');
      setTokens(await api.listTokens(device.id));
      toast.success('Token créé');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Erreur de création du token');
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke() {
    if (!device || !revokeTarget) return;
    setRevoking(true);
    try {
      await api.revokeToken(device.id, revokeTarget.id);
      if (secret?.id === revokeTarget.id) onDismiss(device.id);
      setTokens(await api.listTokens(device.id));
      setRevokeTarget(null);
      toast.success('Token révoqué');
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Erreur de révocation');
    } finally {
      setRevoking(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Liens de réveil — {device.name}</DialogTitle>
            <DialogDescription>
              Un token permet de réveiller cet appareil depuis un raccourci iPhone, sans mot de
              passe. Il n’est affiché qu’une seule fois.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor={`${formId}-label`}>Libellé (facultatif, 60 caractères maximum)</Label>
            <form onSubmit={handleCreate} className="flex flex-col gap-2 sm:flex-row">
              <Input
                id={`${formId}-label`}
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                maxLength={60}
                placeholder="iPhone de la maison"
                className="h-10"
              />
              <Button type="submit" disabled={creating}>
                {creating ? (
                  <Loader2Icon aria-hidden="true" className="animate-spin" />
                ) : (
                  <KeyRoundIcon aria-hidden="true" />
                )}
                Créer
              </Button>
            </form>
            <p role="status" aria-live="polite" className="text-destructive min-h-5 text-sm">
              {feedback}
            </p>
          </div>

          {secret && (
            <div className="bg-muted/50 grid gap-3 rounded-lg border p-3">
              <p className="text-sm">
                Copiez ce lien maintenant : il ne sera plus affiché après fermeture ou rechargement.
                Utilisez HTTPS.
              </p>
              <code className="bg-background max-h-28 overflow-y-auto rounded-md p-2 text-xs break-all">
                {secret.url}
              </code>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void copyToClipboard(secret.url)
                      .then(() => toast.success('Lien copié'))
                      .catch(() => toast.error('Erreur de copie'))
                  }
                >
                  <CopyIcon aria-hidden="true" /> Copier le lien
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => onDismiss(device.id)}
                >
                  Masquer
                </Button>
              </div>
            </div>
          )}

          <Separator />

          <div className="grid gap-2">
            <h3 className="text-sm font-medium">Tokens de cet appareil</h3>
            {loading ? (
              <p className="text-muted-foreground flex items-center gap-2 text-sm">
                <Loader2Icon aria-hidden="true" className="animate-spin" /> Chargement…
              </p>
            ) : tokens.length === 0 ? (
              <p className="text-muted-foreground text-sm">Aucun token créé.</p>
            ) : (
              <ul className="grid gap-2">
                {tokens.map((token) => (
                  <li
                    key={token.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2"
                  >
                    <div className="min-w-0 text-sm">
                      <p className="truncate font-medium">{token.label || `Token ${token.id}`}</p>
                      <p className="text-muted-foreground text-xs">
                        {token.revoked_at ? 'Révoqué' : 'Actif'} · créé le{' '}
                        {formatDate(token.created_at)} · dernière utilisation :{' '}
                        {token.last_used_at ? formatDate(token.last_used_at) : 'jamais'}
                      </p>
                    </div>
                    {!token.revoked_at && (
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        onClick={() => setRevokeTarget(token)}
                        aria-label={`Révoquer ${token.label || `le token ${token.id}`}`}
                      >
                        <Trash2Icon aria-hidden="true" /> Révoquer
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={revokeTarget !== null} onOpenChange={() => setRevokeTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Révoquer ce token ?</AlertDialogTitle>
            <AlertDialogDescription>
              Le lien associé cessera immédiatement de fonctionner. Cette action est définitive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revoking}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={revoking}
              onClick={(event) => {
                event.preventDefault();
                void handleRevoke();
              }}
            >
              Révoquer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
