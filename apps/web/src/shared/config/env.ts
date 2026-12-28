import { z } from 'zod';

const backendEnvSchema = z.object({
  AMPLIFY_BACKEND_URL: z
    .string()
    .trim()
    .url('AMPLIFY_BACKEND_URL debe ser una URL válida')
    .refine((val) => {
      try {
        const parsed = new URL(val);
        if (parsed.protocol === 'https:') return true;
        return (
          parsed.protocol === 'http:' &&
          (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
        );
      } catch {
        return false;
      }
    }, 'AMPLIFY_BACKEND_URL debe usar https:// (o http://localhost en desarrollo)'),
  AMPLIFY_BACKEND_PUBLISHABLE_KEY: z
    .string()
    .trim()
    .min(1, 'AMPLIFY_BACKEND_PUBLISHABLE_KEY es obligatoria'),
});

export type BackendEnv = z.infer<typeof backendEnvSchema>;

export const AUTH_STORAGE_KEY = 'solodev-auth';

export function readBackendEnv(): BackendEnv | null {
  const parsed = backendEnvSchema.safeParse({
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL ?? '',
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '',
  });
  return parsed.success ? parsed.data : null;
}

export function requireBackendEnv(): BackendEnv {
  const parsed = backendEnvSchema.safeParse({
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL ?? '',
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? '',
  });
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Configuración de Amplify Backend incompleta (${details}).`);
  }
  return parsed.data;
}

export function getBackendOrigin(): string | null {
  const raw = process.env.AMPLIFY_BACKEND_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

const jobsEnvSchema = z.object({
  JOBS_API_URL: z.string().trim().url('JOBS_API_URL debe ser una URL válida'),
  JOBS_API_SECRET: z.string().trim().min(16, 'JOBS_API_SECRET debe tener al menos 16 caracteres'),
  VAPID_PUBLIC_KEY: z.string().trim().min(20, 'VAPID_PUBLIC_KEY es obligatoria'),
});

export type JobsEnv = z.infer<typeof jobsEnvSchema>;

export function readJobsEnv(): JobsEnv | null {
  const parsed = jobsEnvSchema.safeParse({
    JOBS_API_URL: process.env.JOBS_API_URL ?? '',
    JOBS_API_SECRET: process.env.JOBS_API_SECRET ?? '',
    VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY ?? '',
  });
  return parsed.success ? parsed.data : null;
}

const modelIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9._/:+-]{2,100}$/, 'Identificador de modelo inválido');

const aiEnvSchema = z.object({
  GEMINI_API_KEY: z.string().trim().min(10).optional(),
  GEMINI_MODEL_PRIMARY: modelIdSchema.default('gemini-3.1-flash-lite'),
  GEMINI_MODEL_REASONING: modelIdSchema.default('gemini-helium'),
  GEMINI_MODEL_FALLBACK: modelIdSchema.default('gemini-3.5-flash-lite'),
  OPENROUTER_API_KEY: z.string().trim().min(10).optional(),
  OPENROUTER_MODEL_VISION: modelIdSchema.default('google/gemma-3-27b-it:free'),
});

export type AiEnv = z.infer<typeof aiEnvSchema>;

export function readAiEnv(): AiEnv {
  const optionalNonEmpty = (raw: string | undefined) => {
    const trimmed = raw?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  };

  const parsed = aiEnvSchema.safeParse({
    GEMINI_API_KEY: optionalNonEmpty(process.env.GEMINI_API_KEY),
    GEMINI_MODEL_PRIMARY: optionalNonEmpty(process.env.GEMINI_MODEL_PRIMARY),
    GEMINI_MODEL_REASONING: optionalNonEmpty(process.env.GEMINI_MODEL_REASONING),
    GEMINI_MODEL_FALLBACK: optionalNonEmpty(process.env.GEMINI_MODEL_FALLBACK),
    OPENROUTER_API_KEY: optionalNonEmpty(process.env.OPENROUTER_API_KEY),
    OPENROUTER_MODEL_VISION: optionalNonEmpty(process.env.OPENROUTER_MODEL_VISION),
  });

  if (parsed.success) return parsed.data;

  return {
    GEMINI_API_KEY: undefined,
    GEMINI_MODEL_PRIMARY: 'gemini-3.1-flash-lite',
    GEMINI_MODEL_REASONING: 'gemini-helium',
    GEMINI_MODEL_FALLBACK: 'gemini-3.5-flash-lite',
    OPENROUTER_API_KEY: undefined,
    OPENROUTER_MODEL_VISION: 'google/gemma-3-27b-it:free',
  };
}

export type NutritionEnv = {
  usdaApiKey: string;
  usingDemoKey: boolean;
};

export function readNutritionEnv(): NutritionEnv {
  const raw = process.env.USDA_API_KEY?.trim();
  if (raw && raw.length >= 10) {
    return { usdaApiKey: raw, usingDemoKey: false };
  }
  return { usdaApiKey: 'DEMO_KEY', usingDemoKey: true };
}
