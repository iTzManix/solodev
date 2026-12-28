import type { AiProvider } from '@/modules/ai';
import { MEAL_ITEM_SOURCE_LABELS } from '@/modules/nutrition/lib/calculations';
import { findBestCommonFoodMatch, normalizeFoodQuery } from '@/modules/nutrition/lib/common-foods';
import { CompositeFoodProvider } from '@/modules/nutrition/server/food-provider';
import { lookupFoodsOnWeb } from '@/modules/nutrition/server/web-nutrition-lookup';
import type {
  FoodWithServings,
  MealItemPer100g,
  MealItemSource,
  MealPhotoItem,
  NormalizedFoodCandidate,
} from '@/modules/nutrition/types';

export type RawMealAiItem = {
  name: string;
  est_grams: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  quantity?: number;
  unit?: string;
  portion_label?: string;
  search_query_es?: string;
  search_query_en?: string;
  explicit_grams?: boolean;
  is_clean?: boolean;
};

const MAX_ITEMS_TO_ENRICH = 15;
const ZERO_CAL_KEYWORDS = ['agua', 'water', 'cafe negro', 'te sin azucar', 'mate sin azucar', 'infusion'];

function roundOne(n: number): number {
  return Math.round(n * 10) / 10;
}

function isLikelyZeroCalorie(name: string): boolean {
  const norm = normalizeFoodQuery(name);
  return ZERO_CAL_KEYWORDS.some((kw) => norm.includes(kw));
}

function isGramUnit(unit?: string): boolean {
  if (!unit) return false;
  const u = normalizeFoodQuery(unit);
  return u === 'g' || u === 'gr' || u === 'gramo' || u === 'gramos' || u === 'ml';
}

function scaleFromPer100g(per100: MealItemPer100g, grams: number) {
  const factor = Math.max(0, grams) / 100;
  return {
    kcal: roundOne(per100.kcal * factor),
    protein_g: roundOne(per100.protein_g * factor),
    carbs_g: roundOne(per100.carbs_g * factor),
    fat_g: roundOne(per100.fat_g * factor),
  };
}

function matchUserFood(
  item: RawMealAiItem,
  userFoods: FoodWithServings[],
): FoodWithServings | null {
  if (userFoods.length === 0) return null;
  const queries = [item.name, item.search_query_es].filter((q): q is string => Boolean(q?.trim()));

  for (const rawQ of queries) {
    const cleanQ = normalizeFoodQuery(rawQ);
    if (cleanQ.length < 2) continue;
    const qTokens = cleanQ.split(' ').filter((t) => t.length >= 2);
    if (qTokens.length === 0) continue;

    for (const food of userFoods) {
      const names = [food.name_es, food.name].filter(Boolean).map(normalizeFoodQuery);
      if (names.includes(cleanQ)) {
        return food;
      }
      const foodTokens = normalizeFoodQuery(`${food.name_es} ${food.name}`).split(' ');
      const allMatch = qTokens.every((qt) =>
        foodTokens.some((ft) => ft === qt || (qt.length >= 4 && ft.startsWith(qt))),
      );
      if (allMatch && foodTokens.filter((t) => t.length >= 2).length <= qTokens.length + 2) {
        return food;
      }
    }
  }
  return null;
}

function pickBestExternalCandidate(
  query: string,
  candidates: NormalizedFoodCandidate[],
): NormalizedFoodCandidate | null {
  if (candidates.length === 0) return null;
  const cleanQ = normalizeFoodQuery(query);
  const qTokens = cleanQ.split(' ').filter((t) => t.length >= 2);
  if (qTokens.length === 0) return null;
  const allowZero = isLikelyZeroCalorie(query);

  let best: { candidate: NormalizedFoodCandidate; score: number } | null = null;

  for (const cand of candidates) {
    if (!allowZero && cand.kcal_100g <= 0 && cand.protein_100g + cand.carbs_100g + cand.fat_100g <= 0) {
      continue;
    }
    const candText = normalizeFoodQuery(`${cand.name_es} ${cand.name}`);
    const candTokens = candText.split(' ').filter((t) => t.length >= 2);
    const matched = qTokens.filter((qt) =>
      candTokens.some((ct) => ct === qt || (qt.length >= 4 && ct.startsWith(qt)) || (ct.length >= 4 && qt.startsWith(ct))),
    ).length;

    const coverage = matched / qTokens.length;
    if (coverage < 0.6) continue;

    const cleanBonus = cand.is_clean ? 10 : 0;
    const exactBonus = candText === cleanQ ? 40 : candText.startsWith(cleanQ) ? 15 : 0;
    const lengthPenalty = Math.max(0, candTokens.length - qTokens.length) * 3;
    const score = coverage * 100 + cleanBonus + exactBonus - lengthPenalty;

    if (!best || score > best.score) {
      best = { candidate: cand, score };
    }
  }

  return best && best.score >= 55 ? best.candidate : null;
}

function buildEnrichedItem(params: {
  raw: RawMealAiItem;
  per100: MealItemPer100g;
  source: MealItemSource;
  sourceLabel?: string;
  sourceUrl?: string | null;
  servingGrams?: number | null;
  foodId?: string | null;
  isClean?: boolean;
}): MealPhotoItem {
  const qty = Number.isFinite(params.raw.quantity) && (params.raw.quantity ?? 0) > 0
    ? (params.raw.quantity as number)
    : 1;
  const unit = (params.raw.unit ?? 'porción').trim() || 'porción';
  const useServing =
    !params.raw.explicit_grams &&
    !isGramUnit(unit) &&
    params.servingGrams !== null &&
    params.servingGrams !== undefined &&
    params.servingGrams > 0;

  const grams = useServing
    ? roundOne(qty * (params.servingGrams as number))
    : roundOne(params.raw.est_grams > 0 ? params.raw.est_grams : 100);
  const gramsPerUnit =
    isGramUnit(unit) && Math.abs(qty - grams) <= 1
      ? 1
      : useServing
        ? roundOne(params.servingGrams as number)
        : grams > 0 && qty > 0
          ? roundOne(grams / qty)
          : null;

  const scaled = scaleFromPer100g(params.per100, grams);
  const portionLabel =
    params.raw.portion_label?.trim() ||
    (isGramUnit(unit) ? `${Math.round(grams)} g` : `${qty} ${unit} (~${Math.round(grams)} g)`);

  return {
    name: params.raw.name.trim(),
    quantity: qty,
    unit,
    portion_label: portionLabel,
    est_grams: grams,
    kcal: scaled.kcal,
    protein_g: scaled.protein_g,
    carbs_g: scaled.carbs_g,
    fat_g: scaled.fat_g,
    per_100g: {
      kcal: roundOne(params.per100.kcal),
      protein_g: roundOne(params.per100.protein_g),
      carbs_g: roundOne(params.per100.carbs_g),
      fat_g: roundOne(params.per100.fat_g),
    },
    grams_per_unit: gramsPerUnit,
    source: params.source,
    source_label: params.sourceLabel ?? MEAL_ITEM_SOURCE_LABELS[params.source],
    source_url: params.sourceUrl ?? null,
    food_id: params.foodId ?? null,
    is_clean: params.isClean ?? params.raw.is_clean ?? true,
  };
}

/**
 * Enriches extracted meal items strictly in order:
 * 1) User's own Postgres catalog (`local_db`)
 * 2) Built-in Bolivian/LatAm catalog (`common_catalog`)
 * 3) Open Food Facts & USDA (`openfoodfacts` / `usda`)
 * 4) Free internet snippet lookup (`web_search`)
 * 5) Initial AI estimate fallback (`ai_estimate`)
 */
export async function enrichMealItems(params: {
  rawItems: RawMealAiItem[];
  provider: AiProvider;
  userFoods?: FoodWithServings[];
  usdaApiKey?: string;
  fetchImpl?: typeof fetch;
  enableExternal?: boolean;
  enableWebLookup?: boolean;
  budgetMs?: number;
}): Promise<{ items: MealPhotoItem[]; sourcesUsed: MealItemSource[] }> {
  const rawList = params.rawItems.slice(0, MAX_ITEMS_TO_ENRICH);
  const userFoods = params.userFoods ?? [];
  const enableExternal = params.enableExternal ?? Boolean(params.usdaApiKey || params.fetchImpl);
  const enableWebLookup = params.enableWebLookup ?? true;
  const deadline = Date.now() + (params.budgetMs ?? 7_500);

  const resolved: Array<MealPhotoItem | null> = new Array(rawList.length).fill(null);
  const pendingExternal: number[] = [];

  // Layers 1 & 2: User DB and Bolivian/LatAm common catalog
  for (let i = 0; i < rawList.length; i += 1) {
    const raw = rawList[i]!;

    const localMatch = matchUserFood(raw, userFoods);
    if (localMatch) {
      const defaultServ =
        localMatch.servings.find((s) => s.is_default) ?? localMatch.servings[0] ?? null;
      resolved[i] = buildEnrichedItem({
        raw,
        per100: {
          kcal: Number(localMatch.kcal_100g),
          protein_g: Number(localMatch.protein_100g),
          carbs_g: Number(localMatch.carbs_100g),
          fat_g: Number(localMatch.fat_100g),
        },
        source: 'local_db',
        servingGrams: defaultServ ? Number(defaultServ.grams) : null,
        foodId: localMatch.id,
        isClean: localMatch.is_clean,
      });
      continue;
    }

    const commonMatch =
      findBestCommonFoodMatch(raw.name) ??
      (raw.search_query_es ? findBestCommonFoodMatch(raw.search_query_es) : null);

    if (commonMatch) {
      const defaultServ = commonMatch.servings.find((s) => s.is_default) ?? commonMatch.servings[0];
      resolved[i] = buildEnrichedItem({
        raw,
        per100: {
          kcal: commonMatch.kcal_100g,
          protein_g: commonMatch.protein_100g,
          carbs_g: commonMatch.carbs_100g,
          fat_g: commonMatch.fat_100g,
        },
        source: 'common_catalog',
        servingGrams:
          defaultServ && defaultServ.label !== '100 g' ? defaultServ.grams : null,
        isClean: commonMatch.is_clean,
      });
      continue;
    }

    pendingExternal.push(i);
  }

  // Layer 3: Open Food Facts & USDA (in parallel across unmatched items, single fast call per source)
  const pendingWeb: number[] = [];
  const extRemaining = deadline - Date.now();
  if (enableExternal && pendingExternal.length > 0 && extRemaining >= 1_800) {
    const foodProvider = new CompositeFoodProvider({
      usdaApiKey: params.usdaApiKey ?? 'DEMO_KEY',
      fetchImpl: params.fetchImpl,
      timeoutMs: Math.min(3_000, extRemaining),
    });

    await Promise.all(
      pendingExternal.map(async (idx) => {
        const raw = rawList[idx]!;
        const qEs = raw.search_query_es?.trim() || raw.name;
        const qEn = raw.search_query_en?.trim() || raw.name;

        const [offRes, usdaRes] = await Promise.allSettled([
          foodProvider.searchExternal(qEs, 'openfoodfacts', { countryCode: null }),
          params.usdaApiKey
            ? foodProvider.searchExternal(qEn, 'usda')
            : Promise.resolve({ usda: [], off: [], warnings: [] }),
        ]);

        const usdaItems = usdaRes.status === 'fulfilled' ? usdaRes.value.usda : [];
        const offItems = offRes.status === 'fulfilled' ? offRes.value.off : [];

        // Prefer USDA Foundation/SR Legacy for generic/fresh foods, otherwise OFF
        const bestUsda = pickBestExternalCandidate(qEn, usdaItems);
        const bestOff = pickBestExternalCandidate(qEs, offItems);
        const chosen = bestUsda ?? bestOff;

        if (chosen) {
          const defaultServ = chosen.servings.find((s) => s.is_default) ?? chosen.servings[0];
          const src: MealItemSource =
            chosen.external_source === 'usda' ? 'usda' : 'openfoodfacts';
          resolved[idx] = buildEnrichedItem({
            raw,
            per100: {
              kcal: chosen.kcal_100g,
              protein_g: chosen.protein_100g,
              carbs_g: chosen.carbs_100g,
              fat_g: chosen.fat_100g,
            },
            source: src,
            servingGrams: defaultServ ? defaultServ.grams : null,
            isClean: chosen.is_clean,
          });
        } else {
          pendingWeb.push(idx);
        }
      }),
    );
  } else {
    pendingWeb.push(...pendingExternal);
  }

  // Layer 4: Free internet lookup (batched snippets -> 1 LLM extraction call, bounded by remaining deadline)
  const webRemaining = deadline - Date.now();
  if (enableWebLookup && pendingWeb.length > 0 && params.provider.name !== 'none' && webRemaining >= 4_000) {
    const snippetTimeoutMs = Math.min(2_200, Math.max(1_000, Math.floor(webRemaining * 0.4)));
    const llmTimeoutMs = Math.min(4_500, Math.max(2_000, webRemaining - 2_000));
    const webMatches = await lookupFoodsOnWeb({
      items: pendingWeb.map((idx) => {
        const raw = rawList[idx]!;
        return {
          index: idx,
          name: raw.name,
          queryEs: raw.search_query_es?.trim() || raw.name,
          queryEn: raw.search_query_en?.trim(),
          unit: raw.unit,
        };
      }),
      provider: params.provider,
      fetchImpl: params.fetchImpl,
      snippetTimeoutMs,
      llmTimeoutMs,
    }).catch(() => new Map());

    for (const idx of pendingWeb) {
      const hit = webMatches.get(idx);
      if (hit) {
        const raw = rawList[idx]!;
        resolved[idx] = buildEnrichedItem({
          raw,
          per100: {
            kcal: hit.kcal_100g,
            protein_g: hit.protein_100g,
            carbs_g: hit.carbs_100g,
            fat_g: hit.fat_100g,
          },
          source: 'web_search',
          sourceLabel: 'Internet',
          sourceUrl: hit.source_url,
          servingGrams: hit.grams_per_unit,
          isClean: hit.is_clean,
        });
      }
    }
  }

  // Layer 5: Fallback to Gemini's calibrated initial estimate
  const finalItems: MealPhotoItem[] = [];
  const usedSet = new Set<MealItemSource>();

  for (let i = 0; i < rawList.length; i += 1) {
    const existing = resolved[i];
    if (existing) {
      finalItems.push(existing);
      if (existing.source) usedSet.add(existing.source);
      continue;
    }

    const raw = rawList[i]!;
    const safeGrams = raw.est_grams > 0 ? raw.est_grams : 100;
    const factor = 100 / safeGrams;
    const aiItem = buildEnrichedItem({
      raw,
      per100: {
        kcal: raw.kcal * factor,
        protein_g: raw.protein_g * factor,
        carbs_g: raw.carbs_g * factor,
        fat_g: raw.fat_g * factor,
      },
      source: 'ai_estimate',
      isClean: raw.is_clean,
    });
    finalItems.push(aiItem);
    usedSet.add('ai_estimate');
  }

  return {
    items: finalItems,
    sourcesUsed: Array.from(usedSet),
  };
}
