import type { AiProvider, AiVisionJsonResult } from '@/modules/ai/types';

export class NullProvider implements AiProvider {
  readonly name = 'none' as const;

  constructor(private readonly reason: 'disabled' | 'not_configured') {}

  async generateVisionJson(): Promise<AiVisionJsonResult> {
    if (this.reason === 'disabled') {
      return {
        ok: false,
        provider: 'none',
        model: 'none',
        code: 'AI_DISABLED',
        message: 'Las funciones de IA están apagadas en Ajustes. Usa registro manual o pegar texto.',
        status: 403,
        latencyMs: 0,
      };
    }

    return {
      ok: false,
      provider: 'none',
      model: 'none',
      code: 'AI_NOT_CONFIGURED',
      message: 'No hay clave de IA configurada en el servidor. Usa registro manual o pegar texto.',
      status: 503,
      latencyMs: 0,
    };
  }
}
