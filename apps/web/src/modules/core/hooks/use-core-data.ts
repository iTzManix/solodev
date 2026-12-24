'use client';

import { useCallback, useEffect, useState } from 'react';
import { applyThemeToDocument } from '@/shared/lib/theme';
import { getCachedView, setCachedView } from '@/shared/lib/view-cache';
import {
  ensureCoreBootstrap,
  listLifeCategories,
  updateUserProfile,
} from '@/modules/core/services/profile-service';
import type { CoreDataState, LifeCategoryRow, ProfileRow, ProfileUpdate } from '@/modules/core/types';

const CORE_CACHE_KEY = 'core:data';

type CachedCoreData = {
  profile: ProfileRow;
  categories: LifeCategoryRow[];
};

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
  const categories = categoriesRes.data ?? [];
  setCachedView<CachedCoreData>(CORE_CACHE_KEY, {
    profile: profileRes.data,
    categories,
  });

  return {
    profile: profileRes.data,
    categories,
    loading: false,
    error: categoriesRes.error,
  };
}

export function useCoreData(initialDisplayName = '') {
  const [state, setState] = useState<CoreDataState>(() => {
    const cached = getCachedView<CachedCoreData>(CORE_CACHE_KEY);
    if (cached) {
      return {
        profile: cached.profile,
        categories: cached.categories,
        loading: false,
        error: null,
      };
    }
    return {
      profile: null,
      categories: [],
      loading: true,
      error: null,
    };
  });

  useEffect(() => {
    let active = true;
    void fetchCoreData(initialDisplayName).then((nextState) => {
      if (!active) return;
      if (nextState.error && getCachedView<CachedCoreData>(CORE_CACHE_KEY)) {
        return;
      }
      setState(nextState);
    });
    return () => {
      active = false;
    };
  }, [initialDisplayName]);

  const reload = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: !prev.profile, error: null }));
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
      setCachedView<CachedCoreData>(CORE_CACHE_KEY, {
        profile: optimistic,
        categories: state.categories,
      });
      if (patch.theme) {
        applyThemeToDocument(patch.theme);
      }

      const res = await updateUserProfile(previous.owner_id, patch);
      if (res.error || !res.data) {
        setState((prev) => ({ ...prev, profile: previous }));
        setCachedView<CachedCoreData>(CORE_CACHE_KEY, {
          profile: previous,
          categories: state.categories,
        });
        applyThemeToDocument(previous.theme);
        return { ok: false, error: res.error ?? 'Error al guardar.' };
      }

      setState((prev) => ({ ...prev, profile: res.data }));
      setCachedView<CachedCoreData>(CORE_CACHE_KEY, {
        profile: res.data,
        categories: state.categories,
      });
      return { ok: true, error: null };
    },
    [state.categories, state.profile],
  );

  return {
    ...state,
    reload,
    saveProfile,
  };
}
