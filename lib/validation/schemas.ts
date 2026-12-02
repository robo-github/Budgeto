import { z } from 'zod';

export const splitRatioSchema = z
  .object({
    needs: z.number().int().min(0).max(100),
    wants: z.number().int().min(0).max(100),
    savings: z.number().int().min(0).max(100),
  })
  .refine((r) => r.needs + r.wants + r.savings === 100, {
    message: 'Bucket percentages must total exactly 100%',
  });

export const positiveAmountPaiseSchema = z
  .number()
  .int()
  .positive('Amount must be greater than ₹0');

export const userNameSchema = z
  .string()
  .trim()
  .min(1, 'Please enter your name')
  .max(40, 'Name must be 40 characters or fewer');

export const fixedExpenseSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1, 'Enter a label').max(30, 'Keep label under 30 chars'),
  amountPaise: z.number().int().min(0, 'Amount cannot be negative'),
  icon: z.string().min(1),
});

