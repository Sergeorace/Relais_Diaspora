import { z } from 'zod';

export const platformSettingsSchema = z.object({
  recidive_threshold: z.number().int().min(1).max(20),
  recidive_window_days: z.number().int().min(1).max(90),
  dispute_timeout_hours: z.number().int().min(1).max(720),
  retention_months: z.number().int().min(1).max(120),
  commission_percent: z.number().int().min(0).max(30),
  receipt_signer_name: z.string().trim().min(2, '2 caractères minimum.').max(255),
  receipt_signer_title: z.string().trim().min(2, '2 caractères minimum.').max(255),
});

export type PlatformSettingsValues = z.infer<typeof platformSettingsSchema>;

export { passwordChangeSchema, type PasswordChangeValues } from '../../auth/schemas/authSchemas';
