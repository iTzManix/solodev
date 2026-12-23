import type { Metadata } from 'next';
import { WifiOff } from 'lucide-react';
import { RetryButton } from '@/app/offline/RetryButton';

export const metadata: Metadata = {
  title: 'Sin conexión',
};

export default function OfflinePage() {
  return (
    <main className="min-h-dvh flex items-center justify-center bg-canvas px-4">
      <section className="w-full max-w-[380px] rounded-md border border-border-default bg-surface-1 p-6 flex flex-col items-start gap-4">
        <span className="size-10 rounded-sm border border-border-default bg-surface-2 flex items-center justify-center text-text-secondary">
          <WifiOff className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <div>
          <h1 className="text-[18px] font-semibold text-text-primary">Sin conexión a internet</h1>
          <p className="text-[13px] text-text-secondary mt-1">
            solodev funciona conectado a tu base de datos. Recupera señal en tu dispositivo y vuelve
            a cargar la vista.
          </p>
        </div>
        <RetryButton />
      </section>
    </main>
  );
}
