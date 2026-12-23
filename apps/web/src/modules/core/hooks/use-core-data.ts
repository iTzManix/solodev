'use client';

import { useCallback, useEffect, useState } from 'react';
import { applyThemeToDocument } from '@/shared/lib/theme';
import {
  ensureCoreBootstrap,
  listLifeCategories,
  updateUserProfile,
} from '@/modules/core/services/profile-service';
import type { CoreDataState, ProfileUpdate } from '@/modules/core/types';

async function fetchCoreData(displayName: string): Promise<CoreDataState> {
  const profileRes = await ensureCoreBootstrap(displayName);
  if (profileRes.error || !profileRes.data) {
    return {
      profile: null,
      categories: [],
      loading: false,
      error: profileRes.error ?? 'No se pudo cargar tu perfil.',
    };
  }

  applyThemeToDocument(profileRes.data.theme);

  const categoriesRes = await listLifeCategories();
  return {
    profile: profileRes.data,
    categories: categoriesRes.data ?? [],
    loading: false,
    error: categoriesRes.error,
  };
}

export function useCoreData(initialDisplayName = '') {
  const [state, setState] = useState<CoreDataState>({
    profile: null,
    categories: [],
    loading: true,
    error: null,
  });

  useEffect(() => {
    let active = true;
    void fetchCoreData(initialDisplayName).then((nextState) => {
      if (active) setState(nextState);
    });
    return () => {
      active = false;
    };
  }, [initialDisplayName]);

  const reload = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    const nextState = await fetchCoreData(initialDisplayName);
    setState(nextState);
  }, [initialDisplayName]);

  const saveProfile = useCallback(
    async (patch: ProfileUpdate) => {
      if (!state.profile) {
        return { ok: false, error: 'Perfil no cargado.' };
      }

      const previous = state.profile;
      const optimistic = { ...previous, ...patch };
      setState((prev) => ({ ...prev, profile: optimistic }));
      if (patch.theme) {
        applyThemeToDocument(patch.theme);
      }

      const res = await updateUserProfile(previous.owner_id, patch);
      if (res.error || !res.data) {
        setState((prev) => ({ ...prev, profile: previous }));
        applyThemeToDocument(previous.theme);
        return { ok: false, error: res.error ?? 'Error al guardar.' };
      }

      setState((prev) => ({ ...prev, profile: res.data }));
      return { ok: true, error: null };
    },
    [state.profile],
  );

  return {
    ...state,
    reload,
    saveProfile,
  };
}
