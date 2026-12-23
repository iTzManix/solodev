import type { Metadata } from 'next';
import { CategoryIcon } from '@/shared/ui/CategoryIcon';
import { EmptyState } from '@/shared/ui/EmptyState';

export const metadata: Metadata = {
  title: 'Dinero',
};

export default function DineroPage() {
  return (
    <EmptyState
      icon={<CategoryIcon icon="Wallet" slug="money" />}
      title="Dinero y Negocios (Fase F4)"
      description="Cuentas con saldo vivo opcional, gastos rápidos en BOB/USD con tasa manual editable, presupuestos, suscripciones, Regla 48 h con aviso Web Push y seguimiento de Startup."
    />
  );
}
