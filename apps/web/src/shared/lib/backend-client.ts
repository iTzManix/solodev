import { createClient, type BackendClient } from '@aws-amplifygen3/backend-client-js';
import { AUTH_STORAGE_KEY, requireBackendEnv } from '@/shared/config/env';
import type { Database } from '@/shared/types/database';

let browserClient: BackendClient<Database, 'public'> | undefined;

export function getBackendClient(): BackendClient<Database, 'public'> {
  if (typeof window === 'undefined') {
    throw new Error('getBackendClient() solo puede invocarse desde código cliente.');
  }
  if (!browserClient) {
    const env = requireBackendEnv();
    browserClient = createClient<Database>(
      env.AMPLIFY_BACKEND_URL,
      env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
      {
        auth: {
          sessionStore: 'cookie',
          storageKey: AUTH_STORAGE_KEY,
          locale: 'es',
        },
      },
    );
  }
  return browserClient;
}
