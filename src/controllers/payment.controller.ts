import type { Request, Response } from 'express';
import { paymentService } from '../services/payment.service';
import { sendSuccess } from '../utils/response';
import { CHOCOLATE } from '../config/constants';

export const paymentController = {
  options(_req: Request, res: Response) {
    sendSuccess(res, {
      unitPrice: CHOCOLATE.UNIT_PRICE_INR,
      presets: CHOCOLATE.PRESETS.map((q) => ({ chocolates: q, amount: q * CHOCOLATE.UNIT_PRICE_INR })),
      minQuantity: CHOCOLATE.MIN_QUANTITY,
      maxQuantity: CHOCOLATE.MAX_QUANTITY,
      currency: 'INR',
      simulated: true,
    });
  },

  async create(req: Request, res: Response) {
    const result = await paymentService.create(req.user!.id, req.body);
    sendSuccess(res, result, { status: 201, message: 'Demo payment session created. No real money will be charged.' });
  },

  async simulateSuccess(req: Request, res: Response) {
    const transaction = await paymentService.simulateSuccess(req.params.id, req.user!.id);
    sendSuccess(res, { transaction }, { message: `Demo payment successful! ${transaction.chocolateQuantity} chocolate(s) sent.` });
  },

  async simulateFailure(req: Request, res: Response) {
    const transaction = await paymentService.simulateFailure(req.params.id, req.user!.id, req.body?.reason);
    sendSuccess(res, { transaction }, { message: 'Demo payment failed. You were not charged.' });
  },

  async cancel(req: Request, res: Response) {
    const transaction = await paymentService.cancel(req.params.id, req.user!.id);
    sendSuccess(res, { transaction }, { message: 'Payment cancelled' });
  },

  async getOne(req: Request, res: Response) {
    sendSuccess(res, { transaction: await paymentService.getForParticipant(req.params.id, req.user!.id) });
  },

  async myTransactions(req: Request, res: Response) {
    const { items, meta } = await paymentService.listSent(req.user!.id, res.locals.query);
    sendSuccess(res, { transactions: items }, { meta });
  },

  async received(req: Request, res: Response) {
    const { items, meta } = await paymentService.listReceived(req.user!.id, res.locals.query);
    sendSuccess(res, { transactions: items }, { meta });
  },
};
