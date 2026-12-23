'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Search, StopCircle } from 'lucide-react';
import { barcodeParamSchema } from '@/modules/nutrition/schemas';
import {
  lookupBarcodeApi,
  saveFoodToCatalog,
} from '@/modules/nutrition/services/nutrition-service';
import type { FoodRow, NormalizedFoodCandidate } from '@/modules/nutrition/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
};

export function BarcodeScannerModal({
  open,
  onClose,
  onFoodSaved,
}: {
  open: boolean;
  onClose: () => void;
  onFoodSaved: (food: FoodRow) => void;
}) {
  const { toast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanning, setScanning] = useState(false);
  const [barcode, setBarcode] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<NormalizedFoodCandidate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const releaseMediaTracks = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const stopCamera = () => {
    setScanning(false);
    releaseMediaTracks();
  };

  useEffect(() => {
    if (!open) {
      releaseMediaTracks();
    }
    return () => {
      releaseMediaTracks();
    };
  }, [open]);

  const performLookup = async (rawCode: string) => {
    const parsed = barcodeParamSchema.safeParse(rawCode);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Código inválido.');
      return;
    }
    setError(null);
    setFound(null);
    setSearching(true);
    const res = await lookupBarcodeApi(parsed.data);
    setSearching(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setFound(res.data.product);
  };

  const startCamera = async () => {
    setError(null);
    const DetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
      }
    ).BarcodeDetector;

    if (!DetectorCtor || !navigator.mediaDevices?.getUserMedia) {
      setError(
        'Tu navegador no soporta escaneo automático con cámara. Escribe el código de barras abajo.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setScanning(true);

      const detector = new DetectorCtor({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'],
      });

      const poll = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const results = await detector.detect(videoRef.current);
          const code = results[0]?.rawValue?.trim();
          if (code && /^\d{8,14}$/.test(code)) {
            setBarcode(code);
            stopCamera();
            await performLookup(code);
            return;
          }
        } catch {
          // Frame decode error; retry next tick
        }
        window.setTimeout(() => {
          void poll();
        }, 350);
      };
      void poll();
    } catch {
      setError('No se pudo acceder a la cámara. Ingresa el código manualmente.');
      stopCamera();
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await performLookup(barcode);
  };

  const handleSaveFound = async () => {
    if (!found) return;
    setSaving(true);
    const res = await saveFoodToCatalog({
      external_source: found.external_source,
      external_id: found.external_id,
      barcode: found.barcode,
      name: found.name,
      name_es: found.name_es,
      brand: found.brand,
      category: found.category,
      kcal_100g: found.kcal_100g,
      protein_100g: found.protein_100g,
      carbs_100g: found.carbs_100g,
      fat_100g: found.fat_100g,
      fiber_100g: found.fiber_100g,
      sugar_100g: found.sugar_100g,
      sodium_mg_100g: found.sodium_mg_100g,
      nutriscore: found.nutriscore,
      is_clean: found.is_clean,
      servings: found.servings,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast('Producto guardado en tu catálogo', 'success');
    onFoodSaved(res.data);
    stopCamera();
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={() => {
        stopCamera();
        onClose();
      }}
      title="Escáner de código de barras"
      description="Consulta productos empaquetados en Open Food Facts (español / Bolivia)."
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-sm border border-border-subtle bg-subtle p-3 flex flex-col items-center gap-3">
          {scanning ? (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full max-h-[240px] rounded-xs bg-canvas object-cover"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={stopCamera}
                icon={<StopCircle className="size-4" />}
              >
                Detener cámara
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="secondary"
              onClick={() => void startCamera()}
              icon={<Camera className="size-4" />}
            >
              Abrir cámara
            </Button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2 items-end">
          <Field id="bc-input" label="O ingresa el código manualmente" className="flex-1">
            <Input
              id="bc-input"
              inputMode="numeric"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Ej. 7771234567890"
              maxLength={14}
            />
          </Field>
          <Button
            type="submit"
            variant="primary"
            loading={searching}
            icon={<Search className="size-4" />}
          >
            Buscar
          </Button>
        </form>

        {error ? (
          <p role="alert" className="text-[13px] text-status-danger">
            {error}
          </p>
        ) : null}

        {found ? (
          <div className="rounded-sm border border-border-default bg-surface-1 p-3.5 flex flex-col gap-2.5">
            <div>
              <p className="text-[14px] font-semibold text-text-primary">{found.name}</p>
              <p className="text-[12px] text-text-secondary">
                {found.brand || 'Sin marca'} · Código {found.barcode}
                {found.nutriscore ? ` · Nutri-Score ${found.nutriscore.toUpperCase()}` : ''}
              </p>
            </div>
            <p className="text-[12px] font-mono tabular-nums text-text-secondary">
              Por 100 g: {found.kcal_100g} kcal · P {found.protein_100g}g · C {found.carbs_100g}g · F{' '}
              {found.fat_100g}g
            </p>
            <Button type="button" variant="primary" loading={saving} onClick={() => void handleSaveFound()}>
              Guardar en mi catálogo
            </Button>
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
