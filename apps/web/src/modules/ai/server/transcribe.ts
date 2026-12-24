import { z } from 'zod';
import type {
  AiProvider,
  AiVisionJsonFailure,
  AllowedAudioMime,
} from '@/modules/ai/types';

export const transcribeResponseSchema = z.object({
  text: z.string().trim().min(1).max(15000),
});

export async function transcribeAudioBuffer(params: {
  provider: AiProvider;
  audioBytes: Uint8Array;
  mimeType: AllowedAudioMime;
  context?: 'journal' | 'book_note';
}): Promise<
  | {
      ok: true;
      text: string;
      meta: {
        provider: AiProvider['name'];
        model: string;
        inputTokens: number;
        outputTokens: number;
        latencyMs: number;
        fallbackUsed: boolean;
      };
    }
  | { ok: false; failure: AiVisionJsonFailure }
> {
  const contextHint =
    params.context === 'book_note'
      ? 'Es una nota, cita o resumen de un libro.'
      : 'Es una entrada personal de diario o reflexión.';

  const res = await params.provider.generateAudioJson({
    feature: 'ai_transcribe_audio',
    systemPrompt: `Eres un transcriptor fiel de voz a texto en español (Bolivia).
${contextHint}
Devuelve EXCLUSIVAMENTE un objeto JSON válido:
{ "text": "Transcripción limpia con puntuación correcta" }
Reglas:
- Conserva el significado exacto y términos técnicos en inglés (Go, API, PR, Docker, etc.).
- Elimina solo muletillas evidentes ("ehhh", "mmm") sin resumir ni inventar ideas.
- Usa saltos de línea entre párrafos si el audio es largo. Sin HTML.`,
    userPrompt: 'Transcribe este audio fielmente al formato JSON solicitado.',
    audioBase64: Buffer.from(params.audioBytes).toString('base64'),
    mimeType: params.mimeType,
    maxOutputTokens: 4096,
  });

  if (!res.ok) return { ok: false, failure: res };

  const parsed = transcribeResponseSchema.safeParse(res.data);
  if (!parsed.success) {
    return {
      ok: false,
      failure: {
        ok: false,
        provider: res.provider,
        model: res.model,
        code: 'AI_INVALID_JSON',
        message: 'No pude transcribir el audio con claridad. Intenta grabar de nuevo.',
        status: 502,
        latencyMs: res.latencyMs,
        inputTokens: res.inputTokens,
        outputTokens: res.outputTokens,
      },
    };
  }

  return {
    ok: true,
    text: parsed.data.text,
    meta: {
      provider: res.provider,
      model: res.model,
      inputTokens: res.inputTokens,
      outputTokens: res.outputTokens,
      latencyMs: res.latencyMs,
      fallbackUsed: res.fallbackUsed,
    },
  };
}
