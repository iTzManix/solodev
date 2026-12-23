import type { Metadata } from 'next';
import { CategoryIcon } from '@/shared/ui/CategoryIcon';
import { EmptyState } from '@/shared/ui/EmptyState';

export const metadata: Metadata = {
  title: 'Ejercicio',
};

export default function EjercicioPage() {
  return (
    <EmptyState
      icon={<CategoryIcon icon="Dumbbell" slug="fitness" />}
      title="Ejercicio (Fase F3)"
      description="Registro rápido de gym, baile, MMA y cardio, carga transitoria de capturas desplazadas por franjas (series 1, 2, 3, F sin guardar imágenes), mapa muscular y racha semanal por meta."
    />
  );
}
