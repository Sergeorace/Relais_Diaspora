import { z } from 'zod';

export const openDisputeSchema = z.object({
  reason: z.string().trim().min(5, '5 caractères minimum.').max(600),
});

export const resolveDisputeSchema = z.object({
  decision_note: z.string().trim().min(5, 'Note tracée requise (5 caractères minimum).').max(600),
});
