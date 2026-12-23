import { z } from 'zod';

export const shoppingListCreateSchema = z.object({
  name: z.string().trim().min(1, 'Escribe un nombre para la lista.').max(80),
  categoryId: z.string().uuid().optional().nullable(),
});

export const shoppingItemSchema = z.object({
  listId: z.string().uuid(),
  name: z.string().trim().min(1, 'Escribe el nombre del artículo.').max(140),
  quantity: z.number().finite().positive('La cantidad debe ser mayor a 0.').max(99999).default(1),
  unit: z.string().trim().max(32).default(''),
  estPriceBob: z.number().finite().min(0, 'El precio no puede ser negativo.').max(999999).nullable().default(null),
  notes: z.string().trim().max(300).default(''),
});
