'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Code,
  Eye,
  Heading2,
  Italic,
  List,
  Loader2,
  Mic,
  PenLine,
  Quote,
  Square,
} from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { SafeMarkdown } from '@/modules/mind/components/SafeMarkdown';
import {
  isBrowserSpeechSupported,
  startBrowserSpeechFallback,
  useVoiceRecorder,
} from '@/modules/ai/hooks/use-voice-recorder';
import type { TranscribeApiResponse } from '@/modules/ai/types';
import { useToast } from '@/shared/ui/Toast';

type EditorMode = 'write' | 'preview';

type ToolDef = {
  label: string;
  icon: typeof Heading2;
  prefix: string;
  suffix: string;
  fallback: string;
};

const TOOLBAR_TOOLS: ToolDef[] = [
  { label: 'Título', icon: Heading2, prefix: '## ', suffix: '', fallback: 'Subtítulo' },
  { label: 'Negrita', icon: Bold, prefix: '**', suffix: '**', fallback: 'negrita' },
  { label: 'Cursiva', icon: Italic, prefix: '*', suffix: '*', fallback: 'cursiva' },
  { label: 'Lista', icon: List, prefix: '- ', suffix: '', fallback: 'elemento' },
  { label: 'Cita', icon: Quote, prefix: '> ', suffix: '', fallback: 'cita' },
  { label: 'Código', icon: Code, prefix: '`', suffix: '`', fallback: 'código' },
];

export function MarkdownEditor({
  id,
  value,
  onChange,
  placeholder = 'Escribe en Markdown...',
  maxLength = 50000,
  minHeightClass = 'min-h-[220px]',
}: {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  maxLength?: number;
  minHeightClass?: string;
}) {
  const { toast } = useToast();
  const [mode, setMode] = useState<EditorMode>('write');
  const [transcribing, setTranscribing] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const valueRef = useRef(value);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const insertDictatedText = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const current = valueRef.current;
    const el = textareaRef.current;
    if (el) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const before = current.slice(0, start);
      const after = current.slice(end);
      const prefixSpace = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
      const suffixSpace = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
      const next = `${before}${prefixSpace}${clean}${suffixSpace}${after}`.slice(0, maxLength);
      onChange(next);
      return;
    }
    const sep = current.trim().length > 0 ? '\n\n' : '';
    onChange(`${current}${sep}${clean}`.slice(0, maxLength));
  };

  const handleTranscribeBlob = async (blob: Blob) => {
    setTranscribing(true);
    try {
      const form = new FormData();
      form.append('audio', blob, 'dictation.webm');
      form.append('context', maxLength <= 10000 ? 'book_note' : 'journal');

      const res = await fetch('/api/ai/transcribe', { method: 'POST', body: form });
      const body = (await res.json().catch(() => null)) as
        | TranscribeApiResponse
        | { error?: { code?: string; message?: string } }
        | null;

      if (!res.ok || !body || !('text' in body)) {
        const msg =
          body && 'error' in body && body.error?.message
            ? body.error.message
            : 'No se pudo transcribir el audio.';
        if ((res.status === 403 || res.status === 503) && isBrowserSpeechSupported()) {
          toast('IA apagada: usando dictado local del navegador.', 'warning');
          startBrowserSpeechFallback({
            onResult: insertDictatedText,
            onError: (errMsg) => toast(errMsg, 'danger'),
          });
          return;
        }
        toast(msg, 'warning');
        return;
      }

      insertDictatedText(body.text);
      toast('Dictado insertado', 'success');
    } catch {
      toast('Error de conexión al transcribir.', 'danger');
    } finally {
      setTranscribing(false);
    }
  };

  const recorder = useVoiceRecorder({
    maxSeconds: 60,
    onAutoStop: (blob) => {
      void handleTranscribeBlob(blob);
    },
  });

  const handleToggleDictation = async () => {
    if (transcribing) return;
    if (recorder.state === 'recording') {
      const blob = await recorder.stopRecording();
      if (blob) {
        await handleTranscribeBlob(blob);
      }
      return;
    }
    const started = await recorder.startRecording();
    if (!started && recorder.error) {
      toast(recorder.error, 'danger');
    }
  };

  const applyWrap = (prefix: string, suffix = '', fallback = 'texto') => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${prefix}${fallback}${suffix}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallback;
    const next = `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`;
    if (next.length > maxLength) return;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    });
  };

  return (
    <div className="rounded-sm border border-border-default bg-surface-1 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5 border-b border-border-subtle bg-subtle">
        <div className="inline-flex rounded-xs border border-border-default bg-surface-2 p-0.5 gap-0.5">
          <button
            type="button"
            onClick={() => setMode('write')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 h-7 rounded-xs text-[12px] font-medium cursor-pointer',
              mode === 'write'
                ? 'bg-surface-1 text-text-primary'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            <PenLine className="size-3.5" strokeWidth={1.75} />
            <span>Escribir</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('preview')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 h-7 rounded-xs text-[12px] font-medium cursor-pointer',
              mode === 'preview'
                ? 'bg-surface-1 text-text-primary'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            <Eye className="size-3.5" strokeWidth={1.75} />
            <span>Vista previa</span>
          </button>
        </div>

        {mode === 'write' ? (
          <div className="flex items-center gap-0.5">
            {TOOLBAR_TOOLS.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.label}
                  type="button"
                  onClick={() => applyWrap(tool.prefix, tool.suffix, tool.fallback)}
                  aria-label={tool.label}
                  title={tool.label}
                  className="inline-flex items-center justify-center size-7 rounded-xs text-text-secondary hover:text-text-primary hover:bg-surface-2 cursor-pointer"
                >
                  <Icon className="size-3.5" strokeWidth={1.75} />
                </button>
              );
            })}

            <span className="w-px h-4 bg-border-subtle mx-1" aria-hidden="true" />

            <button
              type="button"
              onClick={() => void handleToggleDictation()}
              disabled={transcribing}
              aria-label={recorder.state === 'recording' ? 'Detener dictado' : 'Dictar por voz'}
              title="Dictado por voz (audio en memoria, no se guarda)"
              style={
                recorder.state !== 'recording'
                  ? ({ '--btn-tone': 'var(--cat-study-icon)' } as React.CSSProperties)
                  : undefined
              }
              className={cn(
                'inline-flex items-center gap-1 px-2.5 h-7 rounded-xs border text-[11px] font-medium cursor-pointer transition-colors disabled:opacity-50',
                recorder.state === 'recording'
                  ? 'border-status-danger bg-status-danger-bg text-status-danger'
                  : 'btn-accent',
              )}
            >
              {transcribing ? (
                <Loader2 className="size-3 animate-spin" />
              ) : recorder.state === 'recording' ? (
                <Square className="size-3 fill-current" />
              ) : (
                <Mic className="size-3.5" strokeWidth={1.75} />
              )}
              <span className="font-mono tabular-nums">
                {transcribing
                  ? '…'
                  : recorder.state === 'recording'
                    ? `00:${String(recorder.elapsedSec).padStart(2, '0')}`
                    : 'Dictar'}
              </span>
            </button>
          </div>
        ) : null}
      </div>

      {mode === 'write' ? (
        <textarea
          ref={textareaRef}
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          className={cn(
            'w-full resize-y bg-surface-1 px-3 py-2.5 text-text-primary placeholder:text-text-muted focus:outline-none',
            minHeightClass,
          )}
        />
      ) : (
        <div className={cn('px-3.5 py-3 overflow-y-auto', minHeightClass)}>
          {value.trim() ? (
            <SafeMarkdown content={value} />
          ) : (
            <p className="text-[13px] text-text-muted">Nada que previsualizar todavía.</p>
          )}
        </div>
      )}

      <div className="flex items-center justify-between px-3 py-1 border-t border-border-subtle bg-subtle text-[11px] font-mono tabular-nums text-text-muted">
        <span>Markdown seguro (sin HTML)</span>
        <span>
          {value.length.toLocaleString('es-BO')} / {maxLength.toLocaleString('es-BO')}
        </span>
      </div>
    </div>
  );
}
