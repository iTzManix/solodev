'use client';

import { useState, type FormEvent } from 'react';
import { FileText } from 'lucide-react';
import { parseTextViaApi } from '@/modules/fitness/services/fitness-service';
import type { WorkoutSessionDraft } from '@/modules/fitness/types';
import { Button } from '@/shared/ui/Button';
import { Field, Textarea } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';

const EXAMPLE_TEXT = `Push
Duración: 1h 05m

Incline Bench Press
1. 30 kg x 10
2. 30 kg x 9
F. 25 kg x 12

Cable Lateral Raise
1. 7.5 kg x 14
2. 7.5 kg x 12`;

export function TextImportSheet({
  open,
  onClose,
  localDate,
  onDraftReady,
}: {
  open: boolean;
  onClose: () => void;
  localDate: string;
  onDraftReady: (draft: WorkoutSessionDraft) => void;
}) {
  const [text, setText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const trimmed = text.trim();
    if (trimmed.length < 5) {
      setError('Pega el resumen de entrenamiento antes de analizar.');
      return;
    }

    setParsing(true);
    const res = await parseTextViaApi(trimmed, localDate);
    setParsing(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }

    setText('');
    onDraftReady(res.data);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="lg"
      title="Pegar resumen de entrenamiento"
      description="Funciona sin IA: soporta series 1, 2, 3, F (fallo), W (calentamiento), kg y lbs."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field id="text-workout-input" label="Texto copiado de tu app o nota">
          <Textarea
            id="text-workout-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={EXAMPLE_TEXT}
            className="min-h-[220px] font-mono text-[13px]"
            maxLength={10000}
            required
          />
        </Field>

        {error ? (
          <p
            role="alert"
            className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
          >
            {error}
          </p>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setText(EXAMPLE_TEXT)}
          >
            Cargar ejemplo
          </Button>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={parsing}
              icon={<FileText className="size-4" strokeWidth={1.75} />}
            >
              Interpretar
            </Button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
