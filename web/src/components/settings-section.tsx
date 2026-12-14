import { useId, useRef, useState, type FormEvent } from 'react';
import {
  ChevronDownIcon,
  DownloadIcon,
  FileJsonIcon,
  Loader2Icon,
  PlusIcon,
  SettingsIcon,
  Trash2Icon,
  UploadIcon,
} from 'lucide-react';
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import type { ImportStats, Tag } from '@/lib/types';

interface SettingsSectionProps {
  tags: Tag[];
  onTagsChanged: () => Promise<void>;
  onDataChanged: () => Promise<void>;
}

export function SettingsSection({ tags, onTagsChanged, onDataChanged }: SettingsSectionProps) {
  const formId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#23e4fa');
  const [fileName, setFileName] = useState('');
  const [tagFeedback, setTagFeedback] = useState('');
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Tag | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [importPayload, setImportPayload] = useState<unknown>(null);
  const [importName, setImportName] = useState('');
  const [importFeedback, setImportFeedback] = useState('');
  const [importing, setImporting] = useState(false);
  const [importStats, setImportStats] = useState<ImportStats | null>(null);

  async function createTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setTagFeedback('');
    try {
      await api.createTag(name.trim(), color);
      setName('');
      setTagFeedback('Tag créé.');
      toast.success('Tag créé');
      await onTagsChanged();
    } catch (error) {
      setTagFeedback(error instanceof Error ? error.message : 'Erreur de création');
    } finally {
      setCreating(false);
    }
  }

  async function deleteTag() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteTag(deleteTarget.id);
      setDeleteTarget(null);
      toast.success('Tag supprimé');
      await onTagsChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erreur de suppression');
    } finally {
      setDeleting(false);
    }
  }

  async function prepareImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setImportFeedback('');
    setImportStats(null);
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setImportFeedback('Choisissez d’abord un fichier JSON à importer.');
      return;
    }
    try {
      if (file.size > 512 * 1024) throw new Error('Le fichier doit faire moins de 512 Ko.');
      const payload: unknown = JSON.parse(await file.text());
      setImportName(file.name);
      setImportPayload(payload);
    } catch (error) {
      setImportFeedback(
        error instanceof SyntaxError
          ? 'Ce fichier ne contient pas de JSON valide.'
          : error instanceof Error
            ? error.message
            : 'Fichier invalide'
      );
    }
  }

  async function confirmImport() {
    if (!importPayload) return;
    setImporting(true);
    setImportFeedback('');
    try {
      const { stats } = await api.importData(importPayload);
      setImportStats(stats);
      setImportPayload(null);
      setFileName('');
      if (fileRef.current) fileRef.current.value = '';
      toast.success('Import terminé');
      await onDataChanged();
    } catch (error) {
      setImportFeedback(error instanceof Error ? error.message : 'Erreur d’import');
    } finally {
      setImporting(false);
    }
  }

  return (
    <section aria-labelledby="settings-heading">
      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button
            variant="ghost"
            className="text-muted-foreground hover:text-foreground group w-full justify-between px-0 hover:bg-transparent"
          >
            <span id="settings-heading" className="flex items-center gap-2 text-base font-medium">
              <SettingsIcon aria-hidden="true" /> Réglages
            </span>
            <ChevronDownIcon
              aria-hidden="true"
              className="transition-transform group-data-[state=open]:rotate-180"
            />
          </Button>
        </CollapsibleTrigger>

        <CollapsibleContent className="pt-4">
          <div className="grid gap-3 lg:grid-cols-2">
            <Card size="sm">
              <CardHeader>
                <CardTitle>Tags</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                <div className="flex flex-wrap gap-1.5">
                  {tags.length === 0 ? (
                    <p className="text-muted-foreground text-sm">Aucun tag</p>
                  ) : (
                    tags.map((tag) => (
                      <span
                        key={tag.id}
                        className="bg-background inline-flex items-center gap-1 rounded-full border py-1 pr-1 pl-3 text-sm"
                      >
                        {tag.name}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleteTarget(tag)}
                          aria-label={`Supprimer le tag ${tag.name}`}
                        >
                          <Trash2Icon aria-hidden="true" />
                        </Button>
                      </span>
                    ))
                  )}
                </div>

                <form onSubmit={createTag} className="grid gap-3">
                  <div className="grid gap-2">
                    <Label htmlFor={`${formId}-tag-name`}>Nom</Label>
                    <Input
                      id={`${formId}-tag-name`}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={30}
                      required
                      className="h-11"
                    />
                  </div>
                  <div className="flex items-end gap-3">
                    <div className="grid gap-2">
                      <Label htmlFor={`${formId}-tag-color`}>Couleur</Label>
                      <Input
                        id={`${formId}-tag-color`}
                        type="color"
                        value={color}
                        onChange={(event) => setColor(event.target.value)}
                        className="h-11 w-16 p-1"
                      />
                    </div>
                    <Button type="submit" size="lg" disabled={creating}>
                      {creating ? (
                        <Loader2Icon aria-hidden="true" className="animate-spin" />
                      ) : (
                        <PlusIcon aria-hidden="true" />
                      )}
                      Créer
                    </Button>
                  </div>
                  <p role="status" aria-live="polite" className="text-destructive min-h-5 text-sm">
                    {tagFeedback}
                  </p>
                </form>
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardTitle>Import / export</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3">
                <Button asChild variant="outline" className="h-11 justify-start">
                  <a
                    href="/api/export"
                    download="spark-export.json"
                    aria-label="Exporter les appareils"
                  >
                    <DownloadIcon aria-hidden="true" /> Exporter
                  </a>
                </Button>

                <form onSubmit={prepareImport} className="grid gap-3">
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    aria-label="Fichier Spark JSON"
                    onChange={(event) => {
                      setFileName(event.target.files?.[0]?.name ?? '');
                      setImportFeedback('');
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11"
                      onClick={() => fileRef.current?.click()}
                    >
                      <FileJsonIcon aria-hidden="true" /> Choisir
                    </Button>
                    {fileName && (
                      <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm">
                        {fileName}
                      </span>
                    )}
                  </div>
                  <Button type="submit" variant="outline" className="h-11 justify-start">
                    <UploadIcon aria-hidden="true" /> Importer
                  </Button>
                </form>

                {importStats && (
                  <p role="status" className="text-primary text-sm">
                    {importStats.devices} appareil(s) et {importStats.tags} tag(s) importés ;{' '}
                    {importStats.skipped} entrée(s) ignorée(s).
                  </p>
                )}
                <p role="status" aria-live="polite" className="text-destructive min-h-5 text-sm">
                  {importFeedback}
                </p>
              </CardContent>
            </Card>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <AlertDialog open={deleteTarget !== null} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce tag ?</AlertDialogTitle>
            <AlertDialogDescription>
              « {deleteTarget?.name} » sera retiré de tous les appareils. Les appareils eux-mêmes
              sont conservés.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(event) => {
                event.preventDefault();
                void deleteTag();
              }}
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={importPayload !== null} onOpenChange={() => setImportPayload(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Importer {importName} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Les appareils et tags du fichier seront ajoutés. Les doublons seront ignorés.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={importing}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              disabled={importing}
              onClick={(event) => {
                event.preventDefault();
                void confirmImport();
              }}
            >
              {importing ? <Loader2Icon aria-hidden="true" className="animate-spin" /> : null}
              Importer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
