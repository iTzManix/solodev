import { getBackendClient } from '@/shared/lib/backend-client';
import { logger } from '@/shared/lib/logger';
import type { LifeCategoryRow, ProfileRow, ProfileUpdate } from '@/modules/core/types';

export type ServiceResult<T> = {
  data: T | null;
  error: string | null;
};

export async function ensureCoreBootstrap(displayName = ''): Promise<ServiceResult<ProfileRow>> {
  const client = getBackendClient();
  const { data, error } = await client.rpc('ensure_core_bootstrap', {
    p_display_name: displayName,
  });

  if (error) {
    logger.error('core.bootstrap.failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudo inicializar el perfil.' };
  }

  return { data: data as ProfileRow, error: null };
}

export async function listLifeCategories(): Promise<ServiceResult<LifeCategoryRow[]>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('life_categories')
    .select('*')
    .is('archived_at', null)
    .order('position', { ascending: true });

  if (error) {
    logger.error('core.categories.list_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudieron cargar las categorías.' };
  }

  return { data: (data ?? []) as LifeCategoryRow[], error: null };
}

export async function updateUserProfile(
  ownerId: string,
  patch: ProfileUpdate,
): Promise<ServiceResult<ProfileRow>> {
  const client = getBackendClient();
  const { data, error } = await client
    .from('profiles')
    .update(patch)
    .eq('owner_id', ownerId)
    .select('*')
    .single();

  if (error) {
    logger.error('core.profile.update_failed', { code: error.code, requestId: error.requestId });
    return { data: null, error: 'No se pudieron guardar los cambios del perfil.' };
  }

  return { data: data as ProfileRow, error: null };
}
