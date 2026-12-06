import { z } from 'zod';
import { COLOUR_MODE_SLUGS } from './constants.js';

export const usernameSchema = z
  .string()
  .min(3, 'Username must be at least 3 characters')
  .max(20, 'Username must be at most 20 characters')
  .regex(/^[a-zA-Z0-9_]+$/, 'Username may only contain letters, numbers and underscores');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

export const registerSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  email: z.string().email().optional(),
  referralCode: z.string().trim().min(1).max(32).optional(),
  acceptedTerms: z.literal(true, {
    errorMap: () => ({ message: 'You must accept the Terms to continue' }),
  }),
  confirmedAge: z.literal(true, {
    errorMap: () => ({ message: 'You must confirm you are 18 or older' }),
  }),
});

export const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export const colourPickSchema = z.union([
  z.enum(['GREEN', 'RED', 'VIOLET', 'BIG', 'SMALL']),
  z.enum(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']),
]);

export const placeColourBetSchema = z.object({
  mode: z.enum(COLOUR_MODE_SLUGS),
  period: z.string().regex(/^\d{8}(30S|01M|03M|05M)\d{4}$/),
  pick: colourPickSchema,
  /** Rupees are integers; the client sends a string so large values survive JSON. */
  amount: z.string().regex(/^\d+$/),
});

export const diceBetSchema = z.object({
  amount: z.string().regex(/^\d+$/),
  target: z.number().min(0.01).max(99.98),
  direction: z.enum(['OVER', 'UNDER']),
});

export const limboBetSchema = z.object({
  amount: z.string().regex(/^\d+$/),
  target: z.number().min(1.01).max(1_000_000),
});

export const plinkoBetSchema = z.object({
  amount: z.string().regex(/^\d+$/),
  rows: z.number().int().min(8).max(16),
  risk: z.enum(['LOW', 'MEDIUM', 'HIGH']),
});

export const kenoBetSchema = z.object({
  amount: z.string().regex(/^\d+$/),
  picks: z.array(z.number().int().min(1).max(40)).min(1).max(10),
  risk: z.enum(['LOW', 'CLASSIC', 'MEDIUM', 'HIGH']),
});

export const minesStartSchema = z.object({
  amount: z.string().regex(/^\d+$/),
  mines: z.number().int().min(1).max(24),
});

export const clientSeedSchema = z.object({
  clientSeed: z.string().trim().min(1).max(64),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type PlaceColourBetInput = z.infer<typeof placeColourBetSchema>;
