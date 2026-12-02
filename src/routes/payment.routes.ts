import { Router } from 'express';
import { z } from 'zod';
import { paymentController } from '../controllers/payment.controller';
import { requireAuth } from '../middlewares/auth';
import { paymentLimiter } from '../middlewares/rateLimit';
import { validate } from '../middlewares/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { createPaymentSchema, simulateFailureSchema, transactionsQuery } from '../validators/payment.validator';

const router = Router();
// Accepts a Mongo id or a public transaction id (TXN-...).
const txnParam = z.object({ id: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9-]+$/, 'Invalid transaction id') });

router.get('/options', paymentController.options);

router.use(requireAuth);
router.post('/create', paymentLimiter, validate(createPaymentSchema), asyncHandler(paymentController.create));
router.get('/my-transactions', validate(transactionsQuery, 'query'), asyncHandler(paymentController.myTransactions));
router.get('/received', validate(transactionsQuery, 'query'), asyncHandler(paymentController.received));
router.get('/:id', validate(txnParam, 'params'), asyncHandler(paymentController.getOne));
router.post('/:id/simulate-success', paymentLimiter, validate(txnParam, 'params'), asyncHandler(paymentController.simulateSuccess));
router.post(
  '/:id/simulate-failure',
  paymentLimiter,
  validate(txnParam, 'params'),
  validate(simulateFailureSchema),
  asyncHandler(paymentController.simulateFailure),
);
router.post('/:id/cancel', paymentLimiter, validate(txnParam, 'params'), asyncHandler(paymentController.cancel));

export default router;
