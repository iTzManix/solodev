'use client';

import { RefreshCw } from 'lucide-react';
import { Button } from '@/shared/ui/Button';

export function RetryButton() {
  return (
    <Button
      variant="primary"
      onClick={() => window.location.reload()}
      icon={<RefreshCw className="size-4" strokeWidth={1.75} />}
    >
      Reintentar conexión
    </Button>
  );
}
