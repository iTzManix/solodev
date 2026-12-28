import type {
  NormalizedFoodCandidate,
  NormalizedServing,
  NutriScore,
} from '@/modules/nutrition/types';

const USDA_SEARCH_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';
const OFF_SEARCH_URL = 'https://world.openfoodfacts.org/cgi/search.pl';
const OFF_PRODUCT_BASE_URL = 'https://world.openfoodfacts.org/api/v2/product';
const PROVIDER_TIMEOUT_MS = 8000;

export interface FoodProvider {
  readonly source: 'usda' | 'openfoodfacts';
  search(query: string, limit?: number): Promise<NormalizedFoodCandidate[]>;
  getByBarcode?(barcode: string): Promise<NormalizedFoodCandidate | null>;
}

function toFiniteNumber(val: unknown, fallback = 0): number {
  const num = typeof val === 'number' ? val : Number.parseFloat(String(val ?? ''));
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : fallback;
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : Number.parseFloat(String(val));
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : null;
}

function normalizeNutriScore(raw: unknown): NutriScore | null {
  if (typeof raw !== 'string') return null;
  const low = raw.trim().toLowerCase();
  if (low === 'a' || low === 'b' || low === 'c' || low === 'd' || low === 'e') {
    return low;
  }
  return null;
}

async function fetchJsonWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit = {},
  timeoutMs = PROVIDER_TIMEOUT_MS,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      ...init,
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`HTTP_${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

type UsdaNutrient = {
  nutrientId?: number;
  nutrientNumber?: string;
  value?: number;
};

type UsdaMeasure = {
  disseminationText?: string;
  gramWeight?: number;
  rank?: number;
};

type UsdaFoodRaw = {
  fdcId?: number;
  description?: string;
  brandOwner?: string;
  brandName?: string;
  dataType?: string;
  foodCategory?: string;
  gtinUpc?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  foodNutrients?: UsdaNutrient[];
  foodMeasures?: UsdaMeasure[];
};

function readUsdaNutrient(nutrients: UsdaNutrient[], ids: number[], nums: string[]): number | null {
  for (const n of nutrients) {
    if (
      (typeof n.nutrientId === 'number' && ids.includes(n.nutrientId)) ||
      (typeof n.nutrientNumber === 'string' && nums.includes(n.nutrientNumber))
    ) {
      return toNullableNumber(n.value);
    }
  }
  return null;
}

function normalizeUsdaFood(raw: UsdaFoodRaw): NormalizedFoodCandidate | null {
  const name = (raw.description ?? '').trim().slice(0, 200);
  if (!raw.fdcId || !name) return null;

  const nutrients = Array.isArray(raw.foodNutrients) ? raw.foodNutrients : [];
  const kcal = Math.min(1200, readUsdaNutrient(nutrients, [1008, 2047], ['208', '957']) ?? 0);
  const protein = Math.min(100, readUsdaNutrient(nutrients, [1003], ['203']) ?? 0);
  const carbs = Math.min(100, readUsdaNutrient(nutrients, [1005], ['205']) ?? 0);
  const fat = Math.min(100, readUsdaNutrient(nutrients, [1004], ['204']) ?? 0);
  const fiber = readUsdaNutrient(nutrients, [1079], ['291']);
  const sugar = readUsdaNutrient(nutrients, [2000], ['269']);
  const sodium = readUsdaNutrient(nutrients, [1093], ['307']);

  const servings: NormalizedServing[] = [];
  if (Array.isArray(raw.foodMeasures)) {
    for (const m of raw.foodMeasures.slice(0, 5)) {
      const label = (m.disseminationText ?? '').trim().slice(0, 120);
      const grams = toNullableNumber(m.gramWeight);
      if (label && grams && grams > 0 && grams <= 10000) {
        servings.push({
          external_serving_id: null,
          label,
          grams,
          is_default: servings.length === 0,
        });
      }
    }
  }
  if (
    servings.length === 0 &&
    typeof raw.servingSize === 'number' &&
    raw.servingSize > 0 &&
    raw.servingSize <= 10000 &&
    (raw.servingSizeUnit ?? '').toLowerCase() === 'g'
  ) {
    servings.push({
      external_serving_id: null,
      label: `Porción (${raw.servingSize} g)`,
      grams: raw.servingSize,
      is_default: true,
    });
  }

  return {
    external_source: 'usda',
    external_id: String(raw.fdcId),
    barcode: raw.gtinUpc ? raw.gtinUpc.trim().slice(0, 32) : null,
    name,
    name_es: '',
    brand: (raw.brandName ?? raw.brandOwner ?? '').trim().slice(0, 140),
    category: (raw.foodCategory ?? raw.dataType ?? '').trim().slice(0, 100),
    kcal_100g: kcal,
    protein_100g: protein,
    carbs_100g: carbs,
    fat_100g: fat,
    fiber_100g: fiber !== null ? Math.min(100, fiber) : null,
    sugar_100g: sugar !== null ? Math.min(100, sugar) : null,
    sodium_mg_100g: sodium !== null ? Math.min(100000, sodium) : null,
    nutriscore: null,
    is_clean: raw.dataType === 'Foundation' || raw.dataType === 'SR Legacy',
    cached_until: null, // USDA FoodData Central is CC0 (permanent cache allowed)
    servings,
  };
}

export class UsdaProvider implements FoodProvider {
  readonly source = 'usda' as const;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: { apiKey: string; fetchImpl?: typeof fetch; timeoutMs?: number }) {
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;
  }

  async search(query: string, limit = 10): Promise<NormalizedFoodCandidate[]> {
    const url = new URL(USDA_SEARCH_URL);
    url.searchParams.set('api_key', this.apiKey);

    const payload = (await fetchJsonWithTimeout(
      this.fetchImpl,
      url.toString(),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query,
          pageSize: Math.max(1, Math.min(20, limit)),
          dataType: ['Foundation', 'SR Legacy', 'Survey (FNDDS)', 'Branded'],
        }),
      },
      this.timeoutMs,
    )) as { foods?: UsdaFoodRaw[] };

    const rawFoods = Array.isArray(payload.foods) ? payload.foods : [];
    const dataTypeRank = (dt?: string) => {
      if (dt === 'Foundation') return 0;
      if (dt === 'SR Legacy') return 1;
      if (dt === 'Survey (FNDDS)') return 2;
      return 3;
    };

    const sorted = [...rawFoods].sort(
      (a, b) => dataTypeRank(a.dataType) - dataTypeRank(b.dataType),
    );

    const results: NormalizedFoodCandidate[] = [];
    for (const item of sorted) {
      const normalized = normalizeUsdaFood(item);
      if (normalized) results.push(normalized);
      if (results.length >= limit) break;
    }
    return results;
  }
}

type OffProductRaw = {
  code?: string;
  product_name?: string;
  product_name_es?: string;
  brands?: string;
  categories?: string;
  nutriscore_grade?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, unknown>;
};

function normalizeOffProduct(raw: OffProductRaw): NormalizedFoodCandidate | null {
  const nameEs = (raw.product_name_es ?? '').trim().slice(0, 200);
  const name = (raw.product_name ?? nameEs).trim().slice(0, 200);
  const code = (raw.code ?? '').trim().slice(0, 32);
  if (!name || !code) return null;

  const n = raw.nutriments ?? {};
  const kcal = Math.min(
    1200,
    toFiniteNumber(n['energy-kcal_100g'] ?? n['energy-kcal'], 0),
  );
  const protein = Math.min(100, toFiniteNumber(n['proteins_100g'], 0));
  const carbs = Math.min(100, toFiniteNumber(n['carbohydrates_100g'], 0));
  const fat = Math.min(100, toFiniteNumber(n['fat_100g'], 0));
  const fiber = toNullableNumber(n['fiber_100g']);
  const sugar = toNullableNumber(n['sugars_100g']);
  const sodiumG = toNullableNumber(n['sodium_100g']);
  const sodiumMg = sodiumG !== null ? Math.min(100000, Math.round(sodiumG * 1000 * 10) / 10) : null;

  const servings: NormalizedServing[] = [];
  const servGrams = toNullableNumber(raw.serving_quantity);
  if (servGrams && servGrams > 0 && servGrams <= 10000) {
    const label = (raw.serving_size ?? `Porción (${servGrams} g)`).trim().slice(0, 120);
    servings.push({
      external_serving_id: null,
      label,
      grams: servGrams,
      is_default: true,
    });
  }

  const ns = normalizeNutriScore(raw.nutriscore_grade);
  const firstCat = (raw.categories ?? '').split(',')[0]?.trim().slice(0, 100) ?? '';

  return {
    external_source: 'openfoodfacts',
    external_id: code,
    barcode: code,
    name: nameEs || name,
    name_es: nameEs,
    brand: (raw.brands ?? '').split(',')[0]?.trim().slice(0, 140) ?? '',
    category: firstCat,
    kcal_100g: kcal,
    protein_100g: protein,
    carbs_100g: carbs,
    fat_100g: fat,
    fiber_100g: fiber !== null ? Math.min(100, fiber) : null,
    sugar_100g: sugar !== null ? Math.min(100, sugar) : null,
    sodium_mg_100g: sodiumMg,
    nutriscore: ns,
    is_clean: ns === 'a' || ns === 'b',
    cached_until: null, // Open Food Facts is ODbL (permanent cache allowed)
    servings,
  };
}

export class OpenFoodFactsProvider implements FoodProvider {
  readonly source = 'openfoodfacts' as const;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}) {
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? PROVIDER_TIMEOUT_MS;
  }

  async search(
    query: string,
    limit = 10,
    options?: { countryCode?: string | null },
  ): Promise<NormalizedFoodCandidate[]> {
    const primaryCountry: string | null =
      options && 'countryCode' in options ? (options.countryCode ?? null) : 'bo';
    const primary = await this.fetchSearch(query, limit, primaryCountry);
    if (primaryCountry && primary.length < 3) {
      const globalResults = await this.fetchSearch(query, limit, null).catch(() => []);
      const seen = new Set(primary.map((item) => item.external_id ?? item.name.toLowerCase()));
      for (const item of globalResults) {
        const key = item.external_id ?? item.name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          primary.push(item);
          if (primary.length >= limit) break;
        }
      }
    }
    return primary;
  }

  private async fetchSearch(
    query: string,
    limit: number,
    countryCode: string | null,
  ): Promise<NormalizedFoodCandidate[]> {
    const url = new URL(OFF_SEARCH_URL);
    url.searchParams.set('search_terms', query);
    url.searchParams.set('search_simple', '1');
    url.searchParams.set('action', 'process');
    url.searchParams.set('json', '1');
    url.searchParams.set('lc', 'es');
    if (countryCode) {
      url.searchParams.set('cc', countryCode);
    }
    url.searchParams.set('page_size', String(Math.max(1, Math.min(20, limit))));
    url.searchParams.set(
      'fields',
      'code,product_name,product_name_es,brands,categories,nutriscore_grade,serving_size,serving_quantity,nutriments',
    );

    const payload = (await fetchJsonWithTimeout(
      this.fetchImpl,
      url.toString(),
      {
        headers: { 'User-Agent': 'solodev-pwa/1.0 (personal productivity app)' },
      },
      this.timeoutMs,
    )) as { products?: OffProductRaw[] };

    const products = Array.isArray(payload.products) ? payload.products : [];
    const results: NormalizedFoodCandidate[] = [];
    for (const p of products) {
      const normalized = normalizeOffProduct(p);
      if (normalized) results.push(normalized);
      if (results.length >= limit) break;
    }
    return results;
  }

  async getByBarcode(barcode: string): Promise<NormalizedFoodCandidate | null> {
    const safeCode = barcode.replace(/[^\d]/g, '');
    if (safeCode.length < 8 || safeCode.length > 14) return null;

    const url = `${OFF_PRODUCT_BASE_URL}/${encodeURIComponent(safeCode)}.json?fields=code,product_name,product_name_es,brands,categories,nutriscore_grade,serving_size,serving_quantity,nutriments`;
    const payload = (await fetchJsonWithTimeout(this.fetchImpl, url, {
      headers: { 'User-Agent': 'solodev-pwa/1.0 (personal productivity app)' },
    })) as { status?: number; product?: OffProductRaw };

    if (payload.status !== 1 || !payload.product) return null;
    return normalizeOffProduct({ ...payload.product, code: payload.product.code ?? safeCode });
  }
}

export class CompositeFoodProvider {
  private readonly usda: UsdaProvider;
  private readonly off: OpenFoodFactsProvider;

  constructor(options: { usdaApiKey: string; fetchImpl?: typeof fetch; timeoutMs?: number }) {
    this.usda = new UsdaProvider({
      apiKey: options.usdaApiKey,
      fetchImpl: options.fetchImpl,
      timeoutMs: options.timeoutMs,
    });
    this.off = new OpenFoodFactsProvider({
      fetchImpl: options.fetchImpl,
      timeoutMs: options.timeoutMs,
    });
  }

  async searchExternal(
    query: string,
    source: 'all' | 'usda' | 'openfoodfacts' = 'all',
    options?: { countryCode?: string | null },
  ): Promise<{
    usda: NormalizedFoodCandidate[];
    off: NormalizedFoodCandidate[];
    warnings: string[];
  }> {
    const warnings: string[] = [];
    const tasks: Array<Promise<{ kind: 'usda' | 'off'; items: NormalizedFoodCandidate[] }>> = [];

    if (source === 'all' || source === 'usda') {
      tasks.push(
        this.usda.search(query, 8).then((items) => ({ kind: 'usda', items })),
      );
    }
    if (source === 'all' || source === 'openfoodfacts') {
      tasks.push(
        this.off.search(query, 8, options).then((items) => ({ kind: 'off', items })),
      );
    }

    const settled = await Promise.allSettled(tasks);
    let usda: NormalizedFoodCandidate[] = [];
    let off: NormalizedFoodCandidate[] = [];

    settled.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        if (result.value.kind === 'usda') usda = result.value.items;
        else off = result.value.items;
      } else {
        const failedKind = source === 'all' ? (idx === 0 ? 'USDA' : 'Open Food Facts') : source;
        warnings.push(`${failedKind} no respondió a tiempo.`);
      }
    });

    return { usda, off, warnings };
  }

  async lookupBarcode(barcode: string): Promise<NormalizedFoodCandidate | null> {
    return this.off.getByBarcode(barcode);
  }
}

export async function searchOpenFoodFactsGlobal(
  query: string,
  limit = 6,
  fetchImpl?: typeof fetch,
): Promise<NormalizedFoodCandidate[]> {
  const off = new OpenFoodFactsProvider({ fetchImpl });
  return off.search(query, limit, { countryCode: null });
}
