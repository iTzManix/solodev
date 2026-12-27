'use client';

import { useState } from 'react';
import { Download, FileJson, FileSpreadsheet } from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { useToast } from '@/shared/ui/Toast';

type ExportFormat = 'json' | 'csv-transactions' | 'csv-workouts' | 'csv-habits';

const EXPORT_OPTIONS: Array<{
  format: ExportFormat;
  label: string;
  description: string;
  icon: typeof FileJson;
}> = [
  {
    format: 'json',
    label: 'Backup completo (JSON)',
    description: 'Todas tus tablas y registros en formato portable.',
    icon: FileJson,
  },
  {
    format: 'csv-transactions',
    label: 'Transacciones (CSV)',
    description: 'Gastos, ingresos y transferencias en BOB/USD.',
    icon: FileSpreadsheet,
  },
  {
    format: 'csv-workouts',
    label: 'Entrenamientos (CSV)',
    description: 'Historial de sesiones, duración, volumen y RPE.',
    icon: FileSpreadsheet,
  },
  {
    format: 'csv-habits',
    label: 'Hábitos y check-ins (CSV)',
    description: 'Logs diarios, punteos, ánimo, energía y sueño.',
    icon: FileSpreadsheet,
  },
];

export function DataExportCard() {
  const { toast } = useToast();
  const [downloading, setDownloading] = useState<ExportFormat | null>(null);

  const handleDownload = async (format: ExportFormat, label: string) => {
    setDownloading(format);
    try {
      const res = await fetch(`/api/core/export?format=${encodeURIComponent(format)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        toast(body?.error?.message ?? 'No se pudo descargar la exportación.', 'danger');
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const filename = match?.[1] ?? `solodev-export-${format}`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);

      toast(`${label} descargado`, 'success');
    } catch {
      toast('Error de conexión al exportar tus datos.', 'danger');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Exportación y backups"
        description="Tus datos siempre son portables. Además, el servicio Go guarda una copia automática comprimida en S3 cada domingo a las 03:00 (La Paz)."
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {EXPORT_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          return (
            <div
              key={opt.format}
              className="rounded-sm border border-border-subtle bg-subtle p-3 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-start gap-2.5">
                <Icon
                  className="size-4 shrink-0 mt-0.5 text-text-secondary"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-text-primary">{opt.label}</p>
                  <p className="text-[12px] text-text-secondary leading-snug">
                    {opt.description}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={downloading === opt.format}
                disabled={downloading !== null && downloading !== opt.format}
                onClick={() => void handleDownload(opt.format, opt.label)}
                icon={<Download className="size-3.5" strokeWidth={1.75} />}
                className="w-full"
              >
                Descargar
              </Button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
