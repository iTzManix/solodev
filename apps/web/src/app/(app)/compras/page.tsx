import type { Metadata } from 'next';
import { CategoryIcon } from '@/shared/ui/CategoryIcon';
import { EmptyState } from '@/shared/ui/EmptyState';

export const metadata: Metadata = {
  title: 'Compras',
};

export default function ComprasPage() {
  return (
    <EmptyState
      icon={<CategoryIcon icon="Heart" slug="leisure" />}
      title="Compras y Recordatorios (Fase F2)"
      description="Listas de compras (Supermercado, Farmacia, Casa) con paso directo a gasto y notificaciones Web Push en Android gestionadas por el servicio Go."
    />
  );
}
