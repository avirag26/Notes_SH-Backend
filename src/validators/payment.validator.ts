import { z } from 'zod';
import { CHOCOLATE } from '../config/constants';
import { objectId, paginationQuery } from './common';

/**
 * The client may send a chocolate quantity or an amount (must be a multiple of ₹10).
 * The server always recomputes the amount from the quantity; a mismatch is rejected.
 */
export const createPaymentSchema = z
  .object({
    noteId: objectId,
    chocolateQuantity: z.coerce.number().int().min(CHOCOLATE.MIN_QUANTITY).max(CHOCOLATE.MAX_QUANTITY).optional(),
    amount: z.coerce
      .number()
      .int('Amount must be a whole number of rupees')
      .min(CHOCOLATE.UNIT_PRICE_INR, `Minimum amount is ₹${CHOCOLATE.UNIT_PRICE_INR}`)
      .max(CHOCOLATE.UNIT_PRICE_INR * CHOCOLATE.MAX_QUANTITY, `Maximum amount is ₹${CHOCOLATE.UNIT_PRICE_INR * CHOCOLATE.MAX_QUANTITY}`)
      .refine((v) => v % CHOCOLATE.UNIT_PRICE_INR === 0, `Amount must be a multiple of ₹${CHOCOLATE.UNIT_PRICE_INR}`)
      .optional(),
    message: z.string().trim().max(280, 'Message must be at most 280 characters').optional().default(''),
  })
  .refine((d) => d.chocolateQuantity !== undefined || d.amount !== undefined, {
    message: 'Choose a chocolate quantity or amount',
    path: ['chocolateQuantity'],
  })
  .refine(
    (d) => d.chocolateQuantity === undefined || d.amount === undefined || d.amount === d.chocolateQuantity * CHOCOLATE.UNIT_PRICE_INR,
    { message: 'Amount does not match the chocolate quantity', path: ['amount'] },
  );
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;

export const transactionsQuery = paginationQuery.extend({
  status: z.enum(['all', 'PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'EXPIRED']).optional().default('all'),
});

export const simulateFailureSchema = z.object({
  reason: z.string().trim().max(120).optional(),
});
