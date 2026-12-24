const viewCache = new Map<string, unknown>();

export function getCachedView<T>(key: string): T | undefined {
  return viewCache.get(key) as T | undefined;
}

export function setCachedView<T>(key: string, data: T): void {
  viewCache.set(key, data);
}

export function invalidateViewCache(prefix: string): void {
  for (const key of viewCache.keys()) {
    if (key.startsWith(prefix)) {
      viewCache.delete(key);
    }
  }
}

export function clearViewCache(): void {
  viewCache.clear();
}
