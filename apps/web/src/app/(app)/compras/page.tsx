import type { Metadata } from 'next';
import { ShoppingView } from '@/modules/shopping';

export const metadata: Metadata = {
  title: 'Compras',
};

export default function ComprasPage() {
  return <ShoppingView />;
}
