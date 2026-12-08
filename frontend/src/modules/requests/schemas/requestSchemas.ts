import { z } from 'zod';

export const createRequestSchema = z.object({
  type: z.enum(['course', 'service', 'maison', 'construction']),
  title: z.string().trim().min(4, '4 caractères minimum.').max(100),
  description: z.string().trim().min(10, '10 caractères minimum.').max(1500),
  public_zone: z.string().trim().min(2, 'Zone requise.'),
  private_location: z.string().trim().optional(),
  budget_max_xof: z.number().min(1000, 'Minimum 1 000 FCFA.'),
  deadline_at: z.string().min(4, 'Délai requis.'),
  items_or_period: z.string().trim().optional(),
  frequency: z.string().trim().optional(),
});

export type CreateRequestValues = z.infer<typeof createRequestSchema>;
