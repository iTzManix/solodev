'use client';

import { useState, type FormEvent } from 'react';
import { Plus, ScanBarcode, Search } from 'lucide-react';
import { foodSchema } from '@/modules/nutrition/schemas';
import {
  saveFoodToCatalog,
  searchFoodsApi,
} from '@/modules/nutrition/services/nutrition-service';
import type { FoodRow, NormalizedFoodCandidate } from '@/modules/nutrition/types';
import { Button } from '@/shared/ui/Button';
import { Checkbox, Field, Input, Select } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

export function FoodSearchSheet({
  open,
  onClose,
  onOpenBarcode,
  onFoodSaved,
}: {
  open: boolean;
  onClose: () => void;
  onOpenBarcode: () => void;
  onFoodSaved: (food: FoodRow) => void;
}) {
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'all' | 'local' | 'usda' | 'openfoodfacts'>('all');
  const [results, setResults] = useState<NormalizedFoodCandidate[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [savingExtId, setSavingExtId] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState(false);

  // Custom food form state
  const [cName, setCName] = useState('');
  const [cBrand, setCBrand] = useState('');
  const [cKcal, setCKcal] = useState('');
  const [cProt, setCProt] = useState('');
  const [cCarbs, setCCarbs] = useState('');
  const [cFat, setCFat] = useState('');
  const [cServingLabel, setCServingLabel] = useState('1 porción');
  const [cServingGrams, setCServingGrams] = useState('100');
  const [cIsClean, setCIsClean] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingCustom, setSavingCustom] = useState(false);

  const handleSearch = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (query.trim().length < 2) {
      setFormError('Escribe al menos 2 caracteres para buscar.');
      return;
    }
    setFormError(null);
    setSearching(true);
    const res = await searchFoodsApi(query.trim(), source);
    setSearching(false);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    setResults(res.data.results);
    setWarnings(res.data.meta.warnings);
  };

  const handleSaveCandidate = async (cand: NormalizedFoodCandidate) => {
    const key = `${cand.external_source}:${cand.external_id ?? cand.name}`;
    setSavingExtId(key);
    const isCommonCatalog = Boolean(cand.external_id?.startsWith('bol_'));
    const res = await saveFoodToCatalog({
      external_source: isCommonCatalog ? 'custom' : cand.external_source,
      external_id: isCommonCatalog ? null : cand.external_id,
      barcode: cand.barcode,
      name: cand.name,
      name_es: cand.name_es,
      brand: cand.brand,
      category: cand.category,
      kcal_100g: cand.kcal_100g,
      protein_100g: cand.protein_100g,
      carbs_100g: cand.carbs_100g,
      fat_100g: cand.fat_100g,
      fiber_100g: cand.fiber_100g,
      sugar_100g: cand.sugar_100g,
      sodium_mg_100g: cand.sodium_mg_100g,
      nutriscore: cand.nutriscore,
      is_clean: cand.is_clean,
      servings: cand.servings,
    });
    setSavingExtId(null);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast('Alimento guardado en tu catálogo', 'success');
    onFoodSaved(res.data);
  };

  const handleCreateCustom = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const gVal = Number.parseFloat(cServingGrams);
    const parsed = foodSchema.safeParse({
      external_source: 'custom',
      name: cName,
      name_es: cName,
      brand: cBrand,
      kcal_100g: Number.parseFloat(cKcal) || 0,
      protein_100g: Number.parseFloat(cProt) || 0,
      carbs_100g: Number.parseFloat(cCarbs) || 0,
      fat_100g: Number.parseFloat(cFat) || 0,
      is_clean: cIsClean,
      servings:
        Number.isFinite(gVal) && gVal > 0 && cServingLabel.trim()
          ? [
              {
                external_serving_id: null,
                label: cServingLabel.trim(),
                grams: gVal,
                is_default: true,
              },
            ]
          : [],
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Revisa los datos.');
      return;
    }
    setSavingCustom(true);
    const res = await saveFoodToCatalog(parsed.data);
    setSavingCustom(false);
    if (!res.ok) {
      setFormError(res.error);
      return;
    }
    toast('Alimento propio creado', 'success');
    setCName('');
    setCBrand('');
    setCKcal('');
    setCProt('');
    setCCarbs('');
    setCFat('');
    setShowCustomForm(false);
    onFoodSaved(res.data);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Buscar o crear alimento"
      description="Consulta primero tu catálogo local, luego USDA FoodData Central y Open Food Facts."
      size="lg"
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              onClose();
              onOpenBarcode();
            }}
            icon={<ScanBarcode className="size-3.5" />}
          >
            Escanear código
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowCustomForm((v) => !v)}
            icon={<Plus className="size-3.5" />}
          >
            {showCustomForm ? 'Volver al buscador' : 'Crear alimento propio'}
          </Button>
        </div>

        {showCustomForm ? (
          <form onSubmit={handleCreateCustom} className="flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field id="cf-name" label="Nombre">
                <Input id="cf-name" value={cName} onChange={(e) => setCName(e.target.value)} required />
              </Field>
              <Field id="cf-brand" label="Marca (opcional)">
                <Input id="cf-brand" value={cBrand} onChange={(e) => setCBrand(e.target.value)} />
              </Field>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <Field id="cf-kcal" label="Kcal /100g">
                <Input id="cf-kcal" type="number" inputMode="decimal" value={cKcal} onChange={(e) => setCKcal(e.target.value)} required />
              </Field>
              <Field id="cf-p" label="Prot /100g">
                <Input id="cf-p" type="number" inputMode="decimal" value={cProt} onChange={(e) => setCProt(e.target.value)} required />
              </Field>
              <Field id="cf-c" label="Carbs /100g">
                <Input id="cf-c" type="number" inputMode="decimal" value={cCarbs} onChange={(e) => setCCarbs(e.target.value)} required />
              </Field>
              <Field id="cf-f" label="Grasa /100g">
                <Input id="cf-f" type="number" inputMode="decimal" value={cFat} onChange={(e) => setCFat(e.target.value)} required />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field id="cf-serv" label="Porción típica">
                <Input id="cf-serv" value={cServingLabel} onChange={(e) => setCServingLabel(e.target.value)} />
              </Field>
              <Field id="cf-servg" label="Gramos de la porción">
                <Input id="cf-servg" type="number" inputMode="decimal" value={cServingGrams} onChange={(e) => setCServingGrams(e.target.value)} />
              </Field>
            </div>
            <Checkbox
              checked={cIsClean}
              onChange={setCIsClean}
              tone="success"
              label="Alimento limpio / mínimamente procesado"
            />
            {formError ? <p role="alert" className="text-[12px] text-status-danger">{formError}</p> : null}
            <div className="flex justify-end gap-2">
              <Button type="submit" variant="primary" loading={savingCustom}>
                Guardar alimento
              </Button>
            </div>
          </form>
        ) : (
          <>
            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ej. chicken breast, avena, yogurt griego..."
                className="flex-1"
              />
              <Select
                aria-label="Fuente de alimentos"
                value={source}
                onChange={(e) => setSource(e.target.value as 'all' | 'local' | 'usda' | 'openfoodfacts')}
                className="sm:w-[155px]"
              >
                <option value="all">Todas</option>
                <option value="local">Mi catálogo</option>
                <option value="usda">USDA (frescos)</option>
                <option value="openfoodfacts">Open Food Facts</option>
              </Select>
              <Button type="submit" variant="primary" loading={searching} icon={<Search className="size-4" />}>
                Buscar
              </Button>
            </form>

            {formError ? <p role="alert" className="text-[12px] text-status-danger">{formError}</p> : null}
            {warnings.length > 0 ? (
              <p className="text-[12px] text-status-warning">{warnings.join(' · ')}</p>
            ) : null}

            <div className="flex flex-col gap-2 max-h-[380px] overflow-y-auto pr-1">
              {results.map((cand) => {
                const key = `${cand.external_source}:${cand.external_id ?? cand.name}`;
                return (
                  <div
                    key={key}
                    className="rounded-sm border border-border-subtle bg-surface-1 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-text-primary truncate">{cand.name}</p>
                      <p className="text-[11px] font-mono tabular-nums text-text-muted">
                        {cand.external_id?.startsWith('bol_')
                          ? 'Catálogo BO'
                          : cand.external_source.toUpperCase()}{' '}
                        · {cand.kcal_100g} kcal · P{' '}
                        {cand.protein_100g}g · C {cand.carbs_100g}g · F {cand.fat_100g}g
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant={cand.local_id ? 'ghost' : 'secondary'}
                      size="sm"
                      loading={savingExtId === key}
                      onClick={() => void handleSaveCandidate(cand)}
                    >
                      {cand.local_id ? 'En catálogo' : 'Guardar'}
                    </Button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
