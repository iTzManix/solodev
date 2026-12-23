import type { Metadata } from 'next';
import { CategoryIcon } from '@/shared/ui/CategoryIcon';
import { EmptyState } from '@/shared/ui/EmptyState';

export const metadata: Metadata = {
  title: 'Nutrición',
};

export default function NutricionPage() {
  return (
    <EmptyState
      icon={<CategoryIcon icon="Utensils" slug="nutrition" />}
      title="Nutrición (Fase F6)"
      description="Registro híbrido (1 toque para comidas limpias + USDA + escáner Open Food Facts + análisis transitorio de fotos de platos con IA Vision sin guardar imágenes), recetas, Regla 1/3 y alternativas."
    />
  );
}
