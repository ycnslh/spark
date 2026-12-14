import { CopyIcon, LinkIcon, XIcon } from 'lucide-react';
import { toast } from '@/components/ui/toast';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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

  if (entries.length === 0) return null;

  return (
    <section aria-labelledby="links-heading">
      <h2 id="links-heading" className="text-2xl font-semibold tracking-tight">
        Liens
      </h2>
      <p className="sr-only">Liens de réveil créés pendant cette session.</p>

      <div className="mt-4 grid gap-3">
        {entries.map(([deviceId, secret]) => {
          const device = devices.find((item) => item.id === deviceId);
          return (
            <Card key={deviceId} size="sm">
              <CardHeader>
                <CardTitle className="text-base">
                  {device?.name ?? `Appareil ${deviceId}`}
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2">
                <code className="bg-muted/50 max-h-24 overflow-y-auto rounded-md p-2 text-xs break-all">
                  {secret.url}
                </code>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-11"
                    aria-label="Copier le lien"
                    onClick={() =>
                      void copyToClipboard(secret.url)
                        .then(() => toast.success('Lien copié'))
                        .catch(() => toast.error('Erreur de copie'))
                    }
                  >
                    <CopyIcon aria-hidden="true" /> Copier
                  </Button>
                  <Button asChild size="sm" variant="ghost" className="h-11">
                    <a
                      href={secret.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Ouvrir le lien"
                    >
                      <LinkIcon aria-hidden="true" /> Ouvrir
                    </a>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-11"
                    aria-label="Masquer le lien"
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
    </section>
  );
}
