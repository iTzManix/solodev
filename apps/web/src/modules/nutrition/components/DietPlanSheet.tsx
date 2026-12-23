'use client';

import { useState, type FormEvent } from 'react';
import { dietPlanSchema } from '@/modules/nutrition/schemas';
import { saveDietPlan } from '@/modules/nutrition/services/nutrition-service';
import type { DietPlanRow } from '@/modules/nutrition/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';
import { useToast } from '@/shared/ui/Toast';

export function DietPlanSheet({
  open,
  plan,
  onClose,
  onSaved,
}: {
  open: boolean;
  plan: DietPlanRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Metas y reglas de dieta"
      description="Configura tus objetivos diarios de macros, agua y comidas limpias."
    >
      {open ? (
        <DietPlanForm key={plan?.id ?? 'new'} plan={plan} onClose={onClose} onSaved={onSaved} />
      ) : null}
    </Sheet>
  );
}

function DietPlanForm({
  plan,
  onClose,
  onSaved,
}: {
  plan: DietPlanRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(plan?.name ?? 'Plan 60 Días · Comida Limpia');
  const [kcal, setKcal] = useState(String(plan?.kcal_target ?? 2200));
  const [protein, setProtein] = useState(String(plan?.protein_g ?? 150));
  const [carbs, setCarbs] = useState(String(plan?.carbs_g ?? 230));
  const [fat, setFat] = useState(String(plan?.fat_g ?? 70));
  const [fiber, setFiber] = useState(String(plan?.fiber_g ?? 30));
  const [water, setWater] = useState(String(plan?.water_ml_target ?? 3000));
  const [cleanTarget, setCleanTarget] = useState(String(plan?.rules?.clean_meals_target ?? 3));
  const [ruleOneThird, setRuleOneThird] = useState(plan?.rules?.rule_one_third ?? true);
  const [avoidPastries, setAvoidPastries] = useState(plan?.rules?.avoid_pastries ?? true);
  const [avoidFastFood, setAvoidFastFood] = useState(plan?.rules?.avoid_fast_food ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const parsed = dietPlanSchema.safeParse({
      id: plan?.id,
      name,
      kcal_target: Number.parseInt(kcal, 10),
      protein_g: Number.parseFloat(protein),
      carbs_g: Number.parseFloat(carbs),
      fat_g: Number.parseFloat(fat),
      fiber_g: Number.parseFloat(fiber),
      water_ml_target: Number.parseInt(water, 10),
      rules: {
        clean_meals_target: Number.parseInt(cleanTarget, 10),
        rule_one_third: ruleOneThird,
        avoid_pastries: avoidPastries,
        avoid_fast_food: avoidFastFood,
      },
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa tus metas.');
      return;
    }
    setSaving(true);
    const res = await saveDietPlan(parsed.data);
    setSaving(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    toast('Metas de nutrición guardadas', 'success');
    onSaved();
    onClose();
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field id="dp-name" label="Nombre del plan">
        <Input id="dp-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={140} required />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field id="dp-kcal" label="Calorías (kcal)">
          <Input id="dp-kcal" type="number" inputMode="numeric" value={kcal} onChange={(e) => setKcal(e.target.value)} min={500} max={10000} />
        </Field>
        <Field id="dp-water" label="Agua (ml)">
          <Input id="dp-water" type="number" inputMode="numeric" value={water} onChange={(e) => setWater(e.target.value)} min={500} max={10000} />
        </Field>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Field id="dp-prot" label="Proteína (g)">
          <Input id="dp-prot" type="number" inputMode="decimal" value={protein} onChange={(e) => setProtein(e.target.value)} />
        </Field>
        <Field id="dp-carbs" label="Carbs (g)">
          <Input id="dp-carbs" type="number" inputMode="decimal" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
        </Field>
        <Field id="dp-fat" label="Grasas (g)">
          <Input id="dp-fat" type="number" inputMode="decimal" value={fat} onChange={(e) => setFat(e.target.value)} />
        </Field>
        <Field id="dp-fiber" label="Fibra (g)">
          <Input id="dp-fiber" type="number" inputMode="decimal" value={fiber} onChange={(e) => setFiber(e.target.value)} />
        </Field>
      </div>

      <Field id="dp-clean-target" label="Meta diaria de comidas limpias">
        <Input
          id="dp-clean-target"
          type="number"
          inputMode="numeric"
          min={1}
          max={8}
          value={cleanTarget}
          onChange={(e) => setCleanTarget(e.target.value)}
        />
      </Field>

      <div className="flex flex-col gap-2 rounded-sm border border-border-subtle bg-surface-2 p-3 text-[13px]">
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={ruleOneThird}
            onChange={(e) => setRuleOneThird(e.target.checked)}
            className="size-4 accent-[var(--status-success)]"
          />
          <span>Regla 1/3 (proteína + vegetales/fibra + carbos/grasas limpias)</span>
        </label>
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={avoidPastries}
            onChange={(e) => setAvoidPastries(e.target.checked)}
            className="size-4 accent-[var(--status-success)]"
          />
          <span>Anti-masas (reemplazar pan blanco / repostería)</span>
        </label>
        <label className="flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={avoidFastFood}
            onChange={(e) => setAvoidFastFood(e.target.checked)}
            className="size-4 accent-[var(--status-success)]"
          />
          <span>Evitar comida rápida ultraprocesada</span>
        </label>
      </div>

      {error ? (
        <p role="alert" className="text-[12px] text-status-danger">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          Guardar metas
        </Button>
      </div>
    </form>
  );
}
