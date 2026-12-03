import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Adresse e-mail invalide.'),
  password: z.string().min(6, '6 caractères minimum.'),
  rememberMe: z.boolean().optional(),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerStep1Schema = z.object({
  role: z.enum(['client', 'intervenant']),
  pseudonym: z.string().trim().min(2, '2 caractères minimum.').max(40, '40 caractères maximum.'),
  email: z.string().trim().email('Adresse e-mail invalide.'),
  password: z.string().min(8, '8 caractères minimum.'),
  consent: z.boolean().refine((val) => val === true, {
    message: 'Vous devez accepter la politique de confidentialité.',
  }),
});

export type RegisterStep1Values = z.infer<typeof registerStep1Schema>;

export const otpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Saisissez un code à 6 chiffres.'),
});

export type OtpFormValues = z.infer<typeof otpSchema>;
