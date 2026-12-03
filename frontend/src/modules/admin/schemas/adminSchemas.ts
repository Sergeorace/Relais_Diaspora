import { z } from 'zod';

export const platformSettingsSchema = z.object({
  recidive_threshold: z.number().int().min(1).max(20),
  recidive_window_days: z.number().int().min(1).max(90),
  dispute_timeout_hours: z.number().int().min(12).max(720),
  retention_months: z.number().int().min(3).max(120),
  commission_percent: z.number().min(0).max(25),
  receipt_signer_name: z.string().trim().min(2, '2 caractères minimum.').max(80),
  receipt_signer_title: z.string().trim().min(2, '2 caractères minimum.').max(80),
});

export type PlatformSettingsValues = z.infer<typeof platformSettingsSchema>;

export const passwordChangeSchema = z
  .object({
    current_password: z.string().min(6, '6 caractères minimum.'),
    new_password: z.string().min(8, '8 caractères minimum.'),
    confirm_password: z.string().min(8, '8 caractères minimum.'),
  })
  .refine((v) => v.new_password === v.confirm_password, {
    message: 'Les mots de passe ne correspondent pas.',
    path: ['confirm_password'],
  });

export type PasswordChangeValues = z.infer<typeof passwordChangeSchema>;
