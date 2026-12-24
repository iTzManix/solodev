import { clearViewCache } from '@/shared/lib/view-cache';
import { getBackendClient } from '@/shared/lib/backend-client';
import { logger } from '@/shared/lib/logger';
import type { LoginInput } from '@/modules/core/schemas';

export type AuthActionResult = {
  ok: boolean;
  errorMessage: string | null;
};

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'Correo o contraseña incorrectos.',
  EMAIL_NOT_VERIFIED: 'Tu correo todavía no está verificado.',
  EMAIL_PASSWORD_DISABLED: 'El inicio de sesión con contraseña no está habilitado.',
  TOO_MANY_REQUESTS: 'Demasiados intentos. Espera un minuto y vuelve a intentar.',
  over_request_rate_limit: 'Demasiados intentos. Espera un minuto y vuelve a intentar.',
  BANNED_USER: 'Esta cuenta se encuentra deshabilitada.',
  DATABASE_UNAVAILABLE: 'El servidor está despertando. Reintenta en unos segundos.',
  INVALID_ORIGIN: 'Origen no autorizado en la configuración del backend.',
};

export function mapAuthErrorMessage(code: string | undefined, status: number | undefined): string {
  if (status === 0) {
    return 'No se pudo conectar con el servidor. Verifica tu conexión.';
  }
  if (code && code in AUTH_ERROR_MESSAGES) {
    return AUTH_ERROR_MESSAGES[code] ?? 'No se pudo completar la autenticación.';
  }
  return 'No se pudo iniciar sesión. Verifica tus credenciales e intenta nuevamente.';
}

export async function signInWithEmail(input: LoginInput): Promise<AuthActionResult> {
  try {
    const client = getBackendClient();
    const { error } = await client.auth.signIn.email({
      email: input.email,
      password: input.password,
    });

    if (error) {
      logger.warn('auth.sign_in.failed', { code: error.code, status: error.status });
      return {
        ok: false,
        errorMessage: mapAuthErrorMessage(error.code, error.status),
      };
    }

    return { ok: true, errorMessage: null };
  } catch (err) {
    logger.error('auth.sign_in.exception', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return {
      ok: false,
      errorMessage: 'El backend de Amplify aún no está configurado en este entorno.',
    };
  }
}

export async function signOutUser(): Promise<AuthActionResult> {
  try {
    const client = getBackendClient();
    const { error } = await client.auth.signOut();
    if (error) {
      logger.warn('auth.sign_out.failed', { code: error.code, status: error.status });
      return {
        ok: false,
        errorMessage: 'No se pudo cerrar la sesión en el servidor. Intenta otra vez.',
      };
    }
    clearViewCache();
    return { ok: true, errorMessage: null };
  } catch (err) {
    logger.error('auth.sign_out.exception', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return { ok: false, errorMessage: 'Error inesperado al cerrar sesión.' };
  }
}
