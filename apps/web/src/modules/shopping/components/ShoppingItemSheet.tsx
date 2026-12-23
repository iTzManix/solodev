'use client';

import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import type { ShoppingItemRow } from '@/modules/shopping/types';
import { Button } from '@/shared/ui/Button';
import { Field, Input } from '@/shared/ui/Input';
import { Sheet } from '@/shared/ui/Sheet';

function ShoppingItemForm({
  item,
  saving,
  onSave,
  onDelete,
  onClose,
}: {
  item: ShoppingItemRow;
  saving: boolean;
  onSave: (patch: {
    name: string;
    quantity: number;
    unit: string;
    estPriceBob: number | null;
    notes: string;
  }) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [unit, setUnit] = useState(item.unit);
  const [price, setPrice] = useState(item.est_price_bob !== null ? String(item.est_price_bob) : '');
  const [notes, setNotes] = useState(item.notes);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('El nombre no puede estar vacío.');
      return;
    }

    const parsedQty = Number.parseFloat(quantity.replace(',', '.'));
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('La cantidad debe ser mayor a 0.');
      return;
    }

    let parsedPrice: number | null = null;
    if (price.trim() !== '') {
      parsedPrice = Number.parseFloat(price.replace(',', '.'));
      if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
        setError('Precio estimado inválido.');
        return;
      }
    }

    await onSave({
      name: name.trim(),
      quantity: parsedQty,
      unit: unit.trim(),
      estPriceBob: parsedPrice,
      notes: notes.trim(),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <Field id="shop-item-name" label="Artículo">
        <Input
          id="shop-item-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={140}
          required
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field id="shop-item-qty" label="Cantidad">
          <Input
            id="shop-item-qty"
            type="text"
            inputMode="decimal"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="font-mono tabular-nums"
          />
        </Field>
        <Field id="shop-item-unit" label="Unidad (opcional)">
          <Input
            id="shop-item-unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            placeholder="kg, u, lt"
            maxLength={32}
          />
        </Field>
      </div>

      <Field
        id="shop-item-price"
        label="Precio estimado total (Bs)"
        hint="Se suma al subtotal estimado de la lista."
      >
        <Input
          id="shop-item-price"
          type="text"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="0.00"
          className="font-mono tabular-nums"
        />
      </Field>

      <Field id="shop-item-notes" label="Notas (opcional)">
        <Input
          id="shop-item-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Marca, presentación o pasillo"
          maxLength={300}
        />
      </Field>

      {error ? (
        <div
          role="alert"
          className="rounded-sm border border-status-danger bg-status-danger-bg px-3 py-2 text-[13px] text-status-danger"
        >
          {error}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-border-subtle">
        <Button
          type="button"
          variant="danger"
          size="sm"
          disabled={saving}
          onClick={() => void onDelete()}
          icon={<Trash2 className="size-3.5" />}
        >
          Eliminar
        </Button>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" size="sm" loading={saving}>
            Guardar
          </Button>
        </div>
      </div>
    </form>
  );
}

export function ShoppingItemSheet({
  item,
  saving,
  onSave,
  onDelete,
  onClose,
}: {
  item: ShoppingItemRow | null;
  saving: boolean;
  onSave: (patch: {
    name: string;
    quantity: number;
    unit: string;
    estPriceBob: number | null;
    notes: string;
  }) => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}) {
  return (
    <Sheet open={Boolean(item)} onClose={onClose} title="Editar artículo">
      {item ? (
        <ShoppingItemForm
          key={item.id}
          item={item}
          saving={saving}
          onSave={onSave}
          onDelete={onDelete}
          onClose={onClose}
        />
      ) : null}
    </Sheet>
  );
}
