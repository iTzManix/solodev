import type { Metadata } from 'next';
import { CategoryIcon } from '@/shared/ui/CategoryIcon';
import { EmptyState } from '@/shared/ui/EmptyState';

export const metadata: Metadata = {
  title: 'Planner',
};

export default function PlannerPage() {
  return (
    <EmptyState
      icon={<CategoryIcon icon="Terminal" slug="deep_work" />}
      title="Planner (Fase F1)"
      description="Aquí vivirá tu calendario interactivo al minuto con drag-and-drop (jornada 05:00–23:30), importador de horario_60_dias.xlsx, Kanban de tareas, hábitos a construir y eliminar, ciclo de 60 días y check-in nocturno 20:45."
    />
  );
}
