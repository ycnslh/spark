import { CopyIcon, KeyRoundIcon, LinkIcon, XIcon } from 'lucide-react';
import { toast } from '@/components/ui/toast';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { copyToClipboard } from '@/lib/clipboard';
import type { CreatedToken, Device } from '@/lib/types';

interface ShortcutsSectionProps {
  devices: Device[];
  secrets: Map<number, CreatedToken>;
  onDismiss: (deviceId: number) => void;
}

export function ShortcutsSection({ devices, secrets, onDismiss }: ShortcutsSectionProps) {
  const entries = [...secrets.entries()].filter(([deviceId]) =>
    devices.some((device) => device.id === deviceId)
  );

  return (
    <section id="raccourcis" aria-labelledby="links-heading" className="scroll-mt-24">
      <p className="text-primary text-xs font-medium tracking-widest uppercase">Raccourcis</p>
      <h2 id="links-heading" className="mt-1 text-2xl font-semibold tracking-tight">
        Liens directs
      </h2>
      <p className="text-muted-foreground mt-2 max-w-2xl text-sm">
        Créez un token dans la fiche d’un appareil pour obtenir son lien de réveil. Le secret reste
        uniquement en mémoire du navigateur, jusqu’à sa fermeture ou au rechargement.
      </p>

      {entries.length === 0 ? (
        <Card className="mt-4">
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <KeyRoundIcon aria-hidden="true" className="text-muted-foreground size-8" />
            <p className="text-muted-foreground text-sm">
              Aucun lien affiché. Ouvrez « Liens de réveil » dans la fiche d’un appareil.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="mt-4 grid gap-3">
          {entries.map(([deviceId, secret]) => {
            const device = devices.find((item) => item.id === deviceId);
            return (
              <Card key={deviceId}>
                <CardHeader>
                  <CardTitle className="text-base">
                    {device?.name ?? `Appareil ${deviceId}`}
                  </CardTitle>
                  <CardDescription className="flex items-center gap-2">
                    <Badge variant="outline">Secret en mémoire</Badge>À conserver dans un raccourci
                    iPhone.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <code className="bg-muted/50 max-h-24 overflow-y-auto rounded-md border p-2 text-xs break-all">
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
                      <CopyIcon aria-hidden="true" /> Copier
                    </Button>
                    <Button asChild size="sm" variant="ghost">
                      <a href={secret.url} target="_blank" rel="noopener noreferrer">
                        <LinkIcon aria-hidden="true" /> Ouvrir
                      </a>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => onDismiss(deviceId)}
                    >
                      <XIcon aria-hidden="true" /> Masquer
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
