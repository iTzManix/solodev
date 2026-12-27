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
  PASSKEY_USER_VERIFICATION_REQUIRED:
    'Esta passkey requiere verificación del dispositivo (huella, rostro o PIN). Inicia sesión con contraseña.',
  PASSKEY_NOT_FOUND: 'No se encontró una passkey válida para este dispositivo.',
  CREDENTIAL_NOT_FOUND: 'No se encontró una passkey registrada.',
};

export type PasskeySummary = {
  id: string;
  name: string;
  deviceType: string;
  backedUp: boolean;
  createdAt: string | null;
};

export function isBrowserWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials?.get === 'function'
  );
}

function mapPasskeyErrorMessage(code: string | undefined, status: number | undefined, rawMsg?: string): string {
  if (status === 0) {
    return 'No se pudo conectar con el servidor. Verifica tu conexión.';
  }
  if (code && code in AUTH_ERROR_MESSAGES) {
    return AUTH_ERROR_MESSAGES[code] ?? 'No se pudo completar la verificación con passkey.';
  }
  const normalized = (rawMsg ?? '').toLowerCase();
  if (normalized.includes('abort') || normalized.includes('cancel') || normalized.includes('notallowed')) {
    return 'Operación con passkey cancelada en el dispositivo.';
  }
  if (status === 404) {
    return 'Las passkeys aún no están habilitadas en este entorno. Inicia sesión con contraseña.';
  }
  return 'No se pudo completar el acceso con passkey. Puedes usar tu contraseña.';
}

export async function signInWithPasskey(): Promise<AuthActionResult> {
  if (!isBrowserWebAuthnSupported()) {
    return {
      ok: false,
      errorMessage: 'Este navegador no soporta passkeys. Usa correo y contraseña.',
    };
  }
  try {
    const client = getBackendClient();
    const { data, error } = await client.auth.signIn.passkey();
    if (error || !data?.session) {
      logger.warn('auth.passkey.sign_in_failed', { code: error?.code, status: error?.status });
      return {
        ok: false,
        errorMessage: mapPasskeyErrorMessage(error?.code, error?.status, error?.message),
      };
    }
    return { ok: true, errorMessage: null };
  } catch (err) {
    logger.warn('auth.passkey.sign_in_exception', {
      message: err instanceof Error ? err.message : 'unknown',
    });
    return {
      ok: false,
      errorMessage: mapPasskeyErrorMessage(
        undefined,
        undefined,
        err instanceof Error ? err.message : undefined,
      ),
    };
  }
}

export async function listUserPasskeys(): Promise<{
  passkeys: PasskeySummary[];
  errorMessage: string | null;
}> {
  try {
    const client = getBackendClient();
    const { data, error } = await client.auth.passkey.listUserPasskeys();
    if (error) {
      logger.warn('auth.passkey.list_failed', { code: error.code, status: error.status });
      return {
        passkeys: [],
        errorMessage:
          error.status === 404
            ? 'Passkeys aún no habilitadas en este backend.'
            : 'No se pudieron cargar tus passkeys.',
      };
    }
    const items: PasskeySummary[] = (data?.passkeys ?? []).map((p) => ({
      id: p.id,
      name: p.name?.trim() || 'Passkey sin nombre',
      deviceType: p.deviceType ?? 'unknown',
      backedUp: Boolean(p.backedUp),
      createdAt: p.createdAt ?? null,
    }));
    return { passkeys: items, errorMessage: null };
  } catch {
    return { passkeys: [], errorMessage: 'No se pudieron cargar tus passkeys.' };
  }
}

export async function registerPasskey(name: string): Promise<AuthActionResult> {
  if (!isBrowserWebAuthnSupported()) {
    return {
      ok: false,
      errorMessage: 'Este navegador no soporta registro de passkeys.',
    };
  }
  try {
    const client = getBackendClient();
    const trimmed = name.trim().slice(0, 64) || 'Dispositivo solodev';
    const { data, error } = await client.auth.passkey.addPasskey({ name: trimmed });
    if (error || !data) {
      logger.warn('auth.passkey.register_failed', { code: error?.code, status: error?.status });
      return {
        ok: false,
        errorMessage: mapPasskeyErrorMessage(error?.code, error?.status, error?.message),
      };
    }
    return { ok: true, errorMessage: null };
  } catch (err) {
    return {
      ok: false,
      errorMessage: mapPasskeyErrorMessage(
        undefined,
        undefined,
        err instanceof Error ? err.message : undefined,
      ),
    };
  }
}

export async function renameUserPasskey(id: string, name: string): Promise<AuthActionResult> {
  const trimmed = name.trim().slice(0, 64);
  if (!trimmed) {
    return { ok: false, errorMessage: 'Ingresa un nombre válido.' };
  }
  try {
    const client = getBackendClient();
    const { error } = await client.auth.passkey.updatePasskey({ id, name: trimmed });
    if (error) {
      return { ok: false, errorMessage: 'No se pudo renombrar la passkey.' };
    }
    return { ok: true, errorMessage: null };
  } catch {
    return { ok: false, errorMessage: 'Error inesperado al renombrar la passkey.' };
  }
}

export async function deleteUserPasskey(id: string): Promise<AuthActionResult> {
  try {
    const client = getBackendClient();
    const { error } = await client.auth.passkey.deletePasskey({ id });
    if (error) {
      return { ok: false, errorMessage: 'No se pudo eliminar la passkey.' };
    }
    return { ok: true, errorMessage: null };
  } catch {
    return { ok: false, errorMessage: 'Error inesperado al eliminar la passkey.' };
  }
}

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
