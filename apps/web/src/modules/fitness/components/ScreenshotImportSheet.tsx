'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import {
  MAX_SCREENSHOT_BYTES,
  sliceImageFileToTiles,
  type SlicedImageTile,
} from '@/modules/fitness/lib/tile-slicer';
import { mergeParsedTiles } from '@/modules/fitness/lib/tile-merger';
import { parseTileViaApi } from '@/modules/fitness/services/fitness-service';
import type {
  CrossValidationWarning,
  ParsedTilePayload,
  WorkoutSessionDraft,
} from '@/modules/fitness/types';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

type TileState = {
  index: number;
  total: number;
  status: 'pending' | 'processing' | 'done' | 'error';
  error?: string;
  model?: string;
  fallbackUsed?: boolean;
  payload?: ParsedTilePayload;
  exercisesCount: number;
};

export function ScreenshotImportSheet({
  open,
  onClose,
  localDate,
  aiEnabled,
  onDraftReady,
  onSwitchToManual,
  onSwitchToText,
}: {
  open: boolean;
  onClose: () => void;
  localDate: string;
  aiEnabled: boolean;
  onDraftReady: (draft: WorkoutSessionDraft, warnings: CrossValidationWarning[]) => void;
  onSwitchToManual: () => void;
  onSwitchToText: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const tilesRef = useRef<SlicedImageTile[]>([]);

  const [slicing, setSlicing] = useState(false);
  const [running, setRunning] = useState(false);
  const [tiles, setTiles] = useState<TileState[]>([]);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const clearMemory = () => {
    tilesRef.current = [];
    setTiles([]);
    setGlobalError(null);
    setSlicing(false);
    setRunning(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleClose = () => {
    clearMemory();
    onClose();
  };

  const processSingleTile = async (tile: SlicedImageTile): Promise<TileState> => {
    setTiles((prev) =>
      prev.map((item) =>
        item.index === tile.index
          ? { ...item, status: 'processing', error: undefined }
          : item,
      ),
    );

    const res = await parseTileViaApi({
      blob: tile.blob,
      tileIndex: tile.index,
      totalTiles: tile.total,
    });

    if (!res.ok) {
      const next: TileState = {
        index: tile.index,
        total: tile.total,
        status: 'error',
        error: res.error,
        exercisesCount: 0,
      };
      setTiles((prev) => prev.map((item) => (item.index === tile.index ? next : item)));
      return next;
    }

    const next: TileState = {
      index: tile.index,
      total: tile.total,
      status: 'done',
      model: res.data.model,
      fallbackUsed: res.data.fallbackUsed,
      payload: res.data.tile,
      exercisesCount: res.data.tile.exercises.length,
    };
    setTiles((prev) => prev.map((item) => (item.index === tile.index ? next : item)));
    return next;
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setGlobalError(null);

    if (file.size > MAX_SCREENSHOT_BYTES) {
      setGlobalError('La captura supera el límite de 15 MB.');
      return;
    }

    setSlicing(true);
    try {
      const sliced = await sliceImageFileToTiles(file);
      tilesRef.current = sliced;
      setTiles(
        sliced.map((t) => ({
          index: t.index,
          total: t.total,
          status: 'pending',
          exercisesCount: 0,
        })),
      );
      setSlicing(false);

      setRunning(true);
      for (const tile of sliced) {
        await processSingleTile(tile);
      }
    } catch (err) {
      setSlicing(false);
      setGlobalError(
        err instanceof Error ? err.message : 'No se pudo preparar la captura en memoria.',
      );
    } finally {
      setRunning(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRetryTile = async (index: number) => {
    const tile = tilesRef.current.find((t) => t.index === index);
    if (!tile || running) return;
    setRunning(true);
    await processSingleTile(tile);
    setRunning(false);
  };

  const doneTiles = tiles.filter((t) => t.status === 'done' && t.payload);
  const failedTiles = tiles.filter((t) => t.status === 'error');
  const canContinue = doneTiles.length > 0 && !running;

  const handleContinueToDraft = () => {
    const payloads = doneTiles
      .map((t) => t.payload)
      .filter((p): p is ParsedTilePayload => Boolean(p));
    const { draft, warnings } = mergeParsedTiles(payloads, localDate);
    clearMemory();
    onDraftReady(draft, warnings);
  };

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      size="lg"
      title="Importar captura desplazada"
      description="Se corta en franjas en tu dispositivo, se lee con Gemini Vision y se descarta de memoria."
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-sm border border-border-subtle bg-surface-2 px-3 py-2.5 flex items-start gap-2.5 text-[12px] text-text-secondary">
          <ShieldCheck className="size-4 shrink-0 text-status-success mt-0.5" strokeWidth={1.75} />
          <span>
            Privacidad transitoria: la imagen <strong>no se guarda</strong> en S3 ni en PostgreSQL.
            Solo se extraen series, pesos y volumen para que revises el borrador.{' '}
            <Link href="/ajustes#ia" onClick={handleClose} className="text-text-primary underline">
              Ver límites y privacidad
            </Link>
          </span>
        </div>

        {!aiEnabled ? (
          <div className="rounded-sm border border-status-warning bg-status-warning-bg p-3.5 flex flex-col gap-2.5">
            <p className="text-[13px] text-status-warning flex items-start gap-2">
              <AlertTriangle className="size-4 shrink-0 mt-0.5" />
              <span>
                La IA está apagada en tus Ajustes. Actívala para analizar capturas o registra tu
                sesión por texto / manual.
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/ajustes" onClick={handleClose}>
                <Button variant="secondary" size="sm">
                  Ir a Ajustes
                </Button>
              </Link>
              <Button variant="ghost" size="sm" onClick={() => { handleClose(); onSwitchToText(); }}>
                Pegar texto
              </Button>
              <Button variant="ghost" size="sm" onClick={() => { handleClose(); onSwitchToManual(); }}>
                Registro manual
              </Button>
            </div>
          </div>
        ) : (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleFileChange(e.target.files?.[0])}
            />

            <button
              type="button"
              disabled={slicing || running}
              onClick={() => inputRef.current?.click()}
              className={cn(
                'rounded-md border border-dashed border-border-default bg-control-bg px-4 py-8',
                'flex flex-col items-center justify-center gap-2 text-center',
                'hover:border-[var(--cat-fitness-icon)] hover:bg-[var(--cat-fitness-bg)] transition-colors cursor-pointer disabled:opacity-50',
              )}
            >
              {slicing ? (
                <Loader2
                  className="size-6 animate-spin"
                  style={{ color: 'var(--cat-fitness-icon)' }}
                />
              ) : (
                <Upload
                  className="size-6"
                  style={{ color: 'var(--cat-fitness-icon)' }}
                  strokeWidth={1.75}
                />
              )}
              <span className="text-[14px] font-medium text-text-primary">
                {slicing
                  ? 'Cortando captura en franjas…'
                  : 'Seleccionar captura desplazada (PNG, JPG o WebP)'}
              </span>
              <span className="text-[12px] text-text-muted">
                Hasta 15 MB · Franjas de ~1600 px con 15 % de solapamiento
              </span>
            </button>
          </>
        )}

        {globalError ? (
          <p
            role="alert"
            className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
          >
            {globalError}
          </p>
        ) : null}

        {tiles.length > 0 ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-[12px] text-text-secondary">
              <span className="font-medium">
                Progreso: {doneTiles.length}/{tiles.length} franjas leídas
              </span>
              {failedTiles.length > 0 ? (
                <span className="text-status-warning">{failedTiles.length} con error</span>
              ) : null}
            </div>

            <div className="h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
              <div
                className="h-full rounded-full bg-status-success transition-all duration-[var(--duration-base)]"
                style={{
                  width: `${Math.round((doneTiles.length / tiles.length) * 100)}%`,
                }}
              />
            </div>

            <ul className="divide-y divide-border-subtle rounded-md border border-border-default bg-surface-1 overflow-hidden">
              {tiles.map((tile) => (
                <li
                  key={tile.index}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 text-[13px]"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    {tile.status === 'processing' ? (
                      <Loader2 className="size-4 animate-spin text-accent-focus shrink-0" />
                    ) : tile.status === 'done' ? (
                      <CheckCircle2 className="size-4 text-status-success shrink-0" />
                    ) : tile.status === 'error' ? (
                      <AlertTriangle className="size-4 text-status-danger shrink-0" />
                    ) : (
                      <span className="size-4 rounded-full border border-border-strong shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-text-primary truncate">
                        Franja {tile.index + 1}/{tile.total}
                        {tile.index === 0 ? ' (cabecera)' : ''}
                      </p>
                      <p className="text-[11px] text-text-muted truncate">
                        {tile.status === 'done'
                          ? `${tile.exercisesCount} ejercicio(s) · ${tile.model ?? 'gemini'}${tile.fallbackUsed ? ' (respaldo)' : ''}`
                          : tile.status === 'error'
                            ? tile.error ?? 'Error al procesar'
                            : tile.status === 'processing'
                              ? 'Leyendo ejercicios…'
                              : 'En cola'}
                      </p>
                    </div>
                  </div>

                  {tile.status === 'error' ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={running}
                      onClick={() => void handleRetryTile(tile.index)}
                      icon={<RefreshCw className="size-3.5" />}
                    >
                      Reintentar
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
          <Button variant="ghost" onClick={handleClose}>
            Cancelar y descartar
          </Button>
          <Button
            variant="primary"
            disabled={!canContinue}
            onClick={handleContinueToDraft}
            icon={<Sparkles className="size-4" strokeWidth={1.75} />}
          >
            Revisar borrador
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
