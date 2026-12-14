import { z } from 'zod';

export const submitOfferSchema = z.object({
  amount_xof: z.number().int('Montant entier requis.').min(1000, 'Minimum 1 000 FCFA.'),
  estimated_delay_hours: z.number().int('Nombre d’heures entier requis.').min(1, 'Minimum 1 heure.').max(720),
  proposal_note: z.string().trim().min(5, '5 caractères minimum.').max(500),
});

export type SubmitOfferValues = z.infer<typeof submitOfferSchema>;
