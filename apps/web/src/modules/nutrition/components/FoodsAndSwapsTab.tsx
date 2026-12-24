'use client';

import { useState, type FormEvent } from 'react';
import { ArrowRight, Plus, ScanBarcode, Search, Trash2 } from 'lucide-react';
import { foodSwapSchema } from '@/modules/nutrition/schemas';
import {
  archiveFood,
  deleteFoodSwap,
  saveFoodSwap,
  saveFoodToCatalog,
} from '@/modules/nutrition/services/nutrition-service';
import type { FoodSwapWithMeta, FoodWithServings } from '@/modules/nutrition/types';
import { Button, IconButton } from '@/shared/ui/Button';
import { Card, CardHeader } from '@/shared/ui/Card';
import { Field, Input, Select } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

export function FoodsAndSwapsTab({
  foods,
  swaps,
  onOpenSearch,
  onOpenBarcode,
  onChanged,
}: {
  foods: FoodWithServings[];
  swaps: FoodSwapWithMeta[];
  onOpenSearch: () => void;
  onOpenBarcode: () => void;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [filterText, setFilterText] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'custom' | 'usda' | 'openfoodfacts'>('all');
  const [swapSheetOpen, setSwapSheetOpen] = useState(false);
  const [avoidId, setAvoidId] = useState('');
  const [altId, setAltId] = useState('');
  const [reason, setReason] = useState('');
  const [swapError, setSwapError] = useState<string | null>(null);
  const [savingSwap, setSavingSwap] = useState(false);

  const [editingFood, setEditingFood] = useState<FoodWithServings | null>(null);
  const [fName, setFName] = useState('');
  const [fBrand, setFBrand] = useState('');
  const [fKcal, setFKcal] = useState('');
  const [fProt, setFProt] = useState('');
  const [fCarb, setFCarb] = useState('');
  const [fFat, setFFat] = useState('');
  const [fFiber, setFFiber] = useState('');
  const [fClean, setFClean] = useState(true);
  const [savingFood, setSavingFood] = useState(false);

  const openEditFood = (f: FoodWithServings) => {
    setEditingFood(f);
    setFName(f.name_es || f.name);
    setFBrand(f.brand || '');
    setFKcal(String(Number(f.kcal_100g)));
    setFProt(String(Number(f.protein_100g)));
    setFCarb(String(Number(f.carbs_100g)));
    setFFat(String(Number(f.fat_100g)));
    setFFiber(f.fiber_100g !== null ? String(Number(f.fiber_100g)) : '');
    setFClean(f.is_clean);
  };

  const handleSaveFoodEdit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingFood || !fName.trim()) return;
    setSavingFood(true);
    const res = await saveFoodToCatalog({
      id: editingFood.id,
      external_source: editingFood.external_source,
      external_id: editingFood.external_id,
      barcode: editingFood.barcode,
      name: editingFood.name,
      name_es: fName.trim(),
      brand: fBrand.trim(),
      category: editingFood.category,
      kcal_100g: Math.max(0, Number.parseFloat(fKcal) || 0),
      protein_100g: Math.max(0, Number.parseFloat(fProt) || 0),
      carbs_100g: Math.max(0, Number.parseFloat(fCarb) || 0),
      fat_100g: Math.max(0, Number.parseFloat(fFat) || 0),
      fiber_100g: fFiber.trim() ? Math.max(0, Number.parseFloat(fFiber) || 0) : null,
      sugar_100g: editingFood.sugar_100g !== null ? Number(editingFood.sugar_100g) : null,
      sodium_mg_100g:
        editingFood.sodium_mg_100g !== null ? Number(editingFood.sodium_mg_100g) : null,
      nutriscore: editingFood.nutriscore,
      is_clean: fClean,
      servings: [],
    });
    setSavingFood(false);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    toast('Alimento actualizado', 'success');
    setEditingFood(null);
    onChanged();
  };

  const visibleFoods = foods.filter((f) => {
    if (sourceFilter !== 'all' && f.external_source !== sourceFilter) return false;
    if (filterText.trim()) {
      const q = filterText.trim().toLowerCase();
      return (
        f.name.toLowerCase().includes(q) ||
        f.name_es.toLowerCase().includes(q) ||
        f.brand.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleSaveSwap = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSwapError(null);
    const parsed = foodSwapSchema.safeParse({
      food_id: avoidId,
      alternative_food_id: altId,
      reason,
    });
    if (!parsed.success) {
      setSwapError(parsed.error.issues[0]?.message ?? 'Revisa las opciones.');
      return;
    }
    setSavingSwap(true);
    const res = await saveFoodSwap(parsed.data);
    setSavingSwap(false);
    if (!res.ok) {
      setSwapError(res.error);
      return;
    }
    toast('Alternativa guardada', 'success');
    setSwapSheetOpen(false);
    onChanged();
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Alternativas saludables */}
      <Card>
        <CardHeader
          title={`Alternativas saludables (${swaps.length})`}
          description="Reemplazos rápidos para evitar masas o ultraprocesados."
          action={
            <Button
              variant="secondary"
              size="sm"
              disabled={foods.length < 2}
              onClick={() => {
                setAvoidId(foods[0]?.id ?? '');
                setAltId(foods[1]?.id ?? '');
                setReason('');
                setSwapError(null);
                setSwapSheetOpen(true);
              }}
              icon={<Plus className="size-3.5" />}
            >
              Alternativa
            </Button>
          }
        />
        {swaps.length === 0 ? (
          <p className="text-[13px] text-text-secondary">
            Aún no registraste reemplazos.
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle">
            {swaps.map((sw) => (
              <li key={sw.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-[13px] text-text-primary flex flex-wrap items-center gap-1.5">
                    <span className="text-text-secondary line-through">{sw.food_name}</span>
                    <ArrowRight className="size-3.5 text-text-muted shrink-0" />
                    <span className="font-medium text-status-success">{sw.alt_name}</span>
                  </p>
                  {sw.reason ? <p className="text-[12px] text-text-muted mt-0.5">{sw.reason}</p> : null}
                </div>
                <IconButton
                  label="Eliminar alternativa"
                  onClick={() =>
                    void deleteFoodSwap(sw.id).then((res) => {
                      if (res.ok) {
                        toast('Alternativa eliminada', 'neutral');
                        onChanged();
                      }
                    })
                  }
                >
                  <Trash2 className="size-3.5 text-text-muted hover:text-status-danger" />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Catálogo local */}
      <Card>
        <CardHeader
          title={`Catálogo local (${visibleFoods.length})`}
          description="Alimentos guardados de USDA (CC0), Open Food Facts (ODbL) y propios."
          action={
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={onOpenBarcode} icon={<ScanBarcode className="size-3.5" />}>
                Código
              </Button>
              <Button variant="primary" size="sm" onClick={onOpenSearch} icon={<Search className="size-3.5" />}>
                USDA / OFF
              </Button>
            </div>
          }
        />

        <div className="flex flex-col sm:flex-row gap-2 mb-4">
          <Input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filtrar mi catálogo..."
            className="flex-1"
          />
          <Select
            aria-label="Filtrar por fuente"
            value={sourceFilter}
            onChange={(e) =>
              setSourceFilter(e.target.value as 'all' | 'custom' | 'usda' | 'openfoodfacts')
            }
            className="sm:w-[170px]"
          >
            <option value="all">Todas las fuentes</option>
            <option value="custom">Propios</option>
            <option value="usda">USDA</option>
            <option value="openfoodfacts">Open Food Facts</option>
          </Select>
        </div>

        <ul className="flex flex-col divide-y divide-border-subtle">
          {visibleFoods.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-2 py-1.5">
              <button
                type="button"
                onClick={() => openEditFood(f)}
                className="min-w-0 flex-1 text-left px-2 -mx-2 py-1.5 rounded-sm hover:bg-surface-2 cursor-pointer"
              >
                <p className="text-[13px] font-medium text-text-primary truncate">
                  {f.name_es || f.name}
                  {f.brand ? <span className="text-text-muted font-normal"> · {f.brand}</span> : null}
                </p>
                <p className="text-[11px] font-mono tabular-nums text-text-muted">
                  {f.external_source.toUpperCase()} · {Math.round(Number(f.kcal_100g))} kcal · P{' '}
                  {Number(f.protein_100g)}g · C {Number(f.carbs_100g)}g · F {Number(f.fat_100g)}g
                  {!f.is_clean ? ' · Evitar' : ''}
                </p>
              </button>
              <IconButton
                label="Archivar alimento"
                onClick={() =>
                  void archiveFood(f.id).then((res) => {
                    if (res.ok) {
                      toast('Alimento archivado', 'neutral');
                      onChanged();
                    }
                  })
                }
              >
                <Trash2 className="size-3.5 text-text-muted hover:text-status-danger" />
              </IconButton>
            </li>
          ))}
        </ul>
      </Card>

      <Sheet
        open={Boolean(editingFood)}
        onClose={() => setEditingFood(null)}
        title="Detalle y edición de alimento"
        description={
          editingFood
            ? `Valores por 100 g · Fuente: ${editingFood.external_source.toUpperCase()}${editingFood.barcode ? ` · EAN ${editingFood.barcode}` : ''}`
            : undefined
        }
      >
        {editingFood ? (
          <form onSubmit={handleSaveFoodEdit} className="flex flex-col gap-3.5">
            <Field id="fe-name" label="Nombre">
              <Input id="fe-name" value={fName} onChange={(e) => setFName(e.target.value)} required />
            </Field>
            <Field id="fe-brand" label="Marca (opc.)">
              <Input id="fe-brand" value={fBrand} onChange={(e) => setFBrand(e.target.value)} />
            </Field>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <Field id="fe-kcal" label="Kcal / 100g">
                <Input id="fe-kcal" type="number" step="0.1" value={fKcal} onChange={(e) => setFKcal(e.target.value)} className="font-mono" />
              </Field>
              <Field id="fe-prot" label="Proteína g">
                <Input id="fe-prot" type="number" step="0.1" value={fProt} onChange={(e) => setFProt(e.target.value)} className="font-mono" />
              </Field>
              <Field id="fe-carb" label="Carbs g">
                <Input id="fe-carb" type="number" step="0.1" value={fCarb} onChange={(e) => setFCarb(e.target.value)} className="font-mono" />
              </Field>
              <Field id="fe-fat" label="Grasa g">
                <Input id="fe-fat" type="number" step="0.1" value={fFat} onChange={(e) => setFFat(e.target.value)} className="font-mono" />
              </Field>
              <Field id="fe-fib" label="Fibra g">
                <Input id="fe-fib" type="number" step="0.1" value={fFiber} onChange={(e) => setFFiber(e.target.value)} className="font-mono" />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-[13px] cursor-pointer">
              <input
                type="checkbox"
                checked={fClean}
                onChange={(e) => setFClean(e.target.checked)}
                className="size-4 accent-[var(--status-success)]"
              />
              <span>Alineado a comida limpia</span>
            </label>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() =>
                  void archiveFood(editingFood.id).then((res) => {
                    if (res.ok) {
                      toast('Alimento archivado', 'neutral');
                      setEditingFood(null);
                      onChanged();
                    }
                  })
                }
              >
                Archivar
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setEditingFood(null)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="primary" loading={savingFood}>
                  Guardar
                </Button>
              </div>
            </div>
          </form>
        ) : null}
      </Sheet>

      <Sheet open={swapSheetOpen} onClose={() => setSwapSheetOpen(false)} title="Nueva alternativa">
        <form onSubmit={handleSaveSwap} className="flex flex-col gap-3.5">
          <Field id="sw-avoid" label="Alimento a reemplazar">
            <Select id="sw-avoid" value={avoidId} onChange={(e) => setAvoidId(e.target.value)}>
              {foods.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name_es || f.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="sw-alt" label="Alternativa más limpia">
            <Select id="sw-alt" value={altId} onChange={(e) => setAltId(e.target.value)}>
              {foods.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name_es || f.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="sw-reason" label="Motivo (opcional)">
            <Input id="sw-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Ej. Más saciedad y fibra" />
          </Field>
          {swapError ? <p role="alert" className="text-[12px] text-status-danger">{swapError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setSwapSheetOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" loading={savingSwap}>
              Guardar alternativa
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
