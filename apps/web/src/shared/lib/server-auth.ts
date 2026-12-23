import {
  createServerAuth,
  type CookieSource,
  type SessionCookie,
} from '@aws-amplifygen3/auth-js/server';
import { createClient, type BackendClient } from '@aws-amplifygen3/backend-client-js';
import { AUTH_STORAGE_KEY, readBackendEnv } from '@/shared/config/env';
import type { Database } from '@/shared/types/database';

export type ServerAuthUser = {
  id: string;
  email: string | null;
  name: string | null;
  emailVerified: boolean;
};

export type ServerAuthResult = {
  user: ServerAuthUser | null;
  configured: boolean;
  errorCode: string | null;
};

export type ServerSessionContext = ServerAuthResult & {
  accessToken: string | null;
};

export async function verifyServerSession(options: {
  cookies: CookieSource;
  secureCookies?: boolean;
  setCookies?: (cookies: SessionCookie[]) => void;
}): Promise<ServerAuthResult> {
  const env = readBackendEnv();
  if (!env) {
    return { user: null, configured: false, errorCode: 'BACKEND_NOT_CONFIGURED' };
  }

  const normalizedBaseUrl = `${env.AMPLIFY_BACKEND_URL.replace(/\/+$/, '')}/auth`;
  const auth = createServerAuth({
    baseUrl: normalizedBaseUrl,
    publishableKey: env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
    storageKey: AUTH_STORAGE_KEY,
    cookies: options.cookies,
    secureCookies: options.secureCookies ?? true,
    setCookies: options.setCookies,
  });

  const { data, error } = await auth.getUser();
  if (error || !data.user) {
    return {
      user: null,
      configured: true,
      errorCode: error?.code ?? null,
    };
  }

  return {
    user: {
      id: data.user.id,
      email: data.user.email ?? null,
      name: data.user.name ?? null,
      emailVerified: Boolean(data.user.emailVerified),
    },
    configured: true,
    errorCode: null,
  };
}

export async function getServerSessionContext(options: {
  cookies: CookieSource;
  secureCookies?: boolean;
  setCookies?: (cookies: SessionCookie[]) => void;
}): Promise<ServerSessionContext> {
  const env = readBackendEnv();
  if (!env) {
    return { user: null, accessToken: null, configured: false, errorCode: 'BACKEND_NOT_CONFIGURED' };
  }

  const normalizedBaseUrl = `${env.AMPLIFY_BACKEND_URL.replace(/\/+$/, '')}/auth`;
  const auth = createServerAuth({
    baseUrl: normalizedBaseUrl,
    publishableKey: env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
    storageKey: AUTH_STORAGE_KEY,
    cookies: options.cookies,
    secureCookies: options.secureCookies ?? true,
    setCookies: options.setCookies,
  });

  const { data, error } = await auth.getSession();
  if (error || !data.session?.user) {
    return {
      user: null,
      accessToken: null,
      configured: true,
      errorCode: error?.code ?? null,
    };
  }

  const user = data.session.user;
  return {
    user: {
      id: user.id,
      email: user.email ?? null,
      name: user.name ?? null,
      emailVerified: Boolean(user.emailVerified),
    },
    accessToken: data.session.access_token || null,
    configured: true,
    errorCode: null,
  };
}

export function createUserBackendClient(accessToken: string): BackendClient<Database, 'public'> | null {
  const env = readBackendEnv();
  if (!env || !accessToken) return null;
  return createClient<Database>(env.AMPLIFY_BACKEND_URL, env.AMPLIFY_BACKEND_PUBLISHABLE_KEY, {
    webTokenProvider: async () => accessToken,
  });
}
