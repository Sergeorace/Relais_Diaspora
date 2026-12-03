import { z } from 'zod';

export const releaseOtpSchema = z.object({
  otp: z.string().trim().min(4, 'Code OTP requis.'),
});
