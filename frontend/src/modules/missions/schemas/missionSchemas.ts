import { z } from 'zod';

export const deliveryCodeSchema = z.object({
  delivery_code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Code à 6 chiffres requis.'),
});

export const reviewSchema = z.object({
  rating: z.number().min(1).max(5),
  comment: z.string().trim().min(3, '3 caractères minimum.').max(500),
});
