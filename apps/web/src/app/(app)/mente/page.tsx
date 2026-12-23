import type { Metadata } from 'next';
import { CategoryIcon } from '@/shared/ui/CategoryIcon';
import { EmptyState } from '@/shared/ui/EmptyState';

export const metadata: Metadata = {
  title: 'Mente',
};

export default function MentePage() {
  return (
    <EmptyState
      icon={<CategoryIcon icon="BookOpen" slug="study" />}
      title="Mente (Fase F5)"
      description="Kanban de libros, cola ordenada de lectura de 60 días, cronómetro de sesiones por timestamp (páginas/min), notas, diario en Markdown seguro y meditación."
    />
  );
}
