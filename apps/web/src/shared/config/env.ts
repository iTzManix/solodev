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
