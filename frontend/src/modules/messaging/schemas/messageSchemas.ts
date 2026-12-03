import { z } from 'zod';

export const messageSchema = z.object({
  body: z.string().trim().min(1, 'Message requis.').max(1000),
});

export type MessageFormValues = z.infer<typeof messageSchema>;
