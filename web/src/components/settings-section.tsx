import { useId, useRef, useState, type FormEvent } from 'react';
import {
  DownloadIcon,
  FileJsonIcon,
  Loader2Icon,
  PlusIcon,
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
    <section id="reglages" aria-labelledby="settings-heading" className="scroll-mt-24">
      <p className="text-primary text-xs font-medium tracking-widest uppercase">À votre façon</p>
      <h2 id="settings-heading" className="mt-1 text-2xl font-semibold tracking-tight">
        Organiser et sauvegarder
      </h2>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Tags</CardTitle>
            <CardDescription>
              Regroupez vos appareils. Associez les tags depuis leur fiche de modification.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              {tags.length === 0 ? (
                <p className="text-muted-foreground text-sm">Aucun tag pour le moment.</p>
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
                <Label htmlFor={`${formId}-tag-name`}>Nom du tag</Label>
                <Input
                  id={`${formId}-tag-name`}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={30}
                  required
                  className="h-10"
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
                    className="h-10 w-16 p-1"
                  />
                </div>
                <Button type="submit" disabled={creating}>
                  {creating ? (
                    <Loader2Icon aria-hidden="true" className="animate-spin" />
                  ) : (
                    <PlusIcon aria-hidden="true" />
                  )}
                  Créer le tag
                </Button>
              </div>
              <p role="status" aria-live="polite" className="text-destructive min-h-5 text-sm">
                {tagFeedback}
              </p>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Import et export</CardTitle>
            <CardDescription>
              Sauvegardez vos appareils et leurs tags au format JSON. Les tokens et les
              planifications ne sont pas exportés.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Button asChild variant="outline" className="justify-start">
              <a href="/api/export" download="spark-export.json">
                <DownloadIcon aria-hidden="true" /> Exporter les appareils
              </a>
            </Button>

            <form onSubmit={prepareImport} className="grid gap-3">
              <div className="grid gap-2">
                <Label>Fichier Spark (.json)</Label>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(event) => {
                    setFileName(event.target.files?.[0]?.name ?? '');
                    setImportFeedback('');
                  }}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
                    <FileJsonIcon aria-hidden="true" /> Choisir un fichier
                  </Button>
                  <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm">
                    {fileName || 'Aucun fichier sélectionné'}
                  </span>
                </div>
              </div>
              <Button type="submit" variant="outline" className="justify-start">
                <UploadIcon aria-hidden="true" /> Préparer l’import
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
              Les appareils et tags du fichier seront ajoutés à Spark. Les doublons seront ignorés.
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
