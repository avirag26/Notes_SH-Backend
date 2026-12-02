import { z } from 'zod';
import { paginationQuery } from './common';

export const upsertReviewSchema = z.object({
  rating: z.coerce.number().int('Rating must be a whole number').min(1, 'Choose a rating from 1 to 5').max(5, 'Choose a rating from 1 to 5'),
  comment: z.string().trim().max(1000, 'Review must be at most 1000 characters').optional().default(''),
});
export type UpsertReviewInput = z.infer<typeof upsertReviewSchema>;

export const listReviewsQuery = paginationQuery.extend({
  sort: z.enum(['newest', 'highest', 'lowest']).optional().default('newest'),
});
