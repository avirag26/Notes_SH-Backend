import { Router } from 'express';
import { noteController } from '../controllers/note.controller';
import { optionalAuth, requireAuth, requireFileAuth } from '../middlewares/auth';
import { reviewLimiter, uploadLimiter } from '../middlewares/rateLimit';
import { reviewController } from '../controllers/review.controller';
import { listReviewsQuery, upsertReviewSchema } from '../validators/review.validator';
import { noteUpload } from '../middlewares/upload';
import { validate } from '../middlewares/validate';
import { asyncHandler } from '../utils/asyncHandler';
import { idParam } from '../validators/common';
import { createNoteSchema, listNotesQuery, myUploadsQuery, updateNoteSchema } from '../validators/note.validator';

const router = Router();

// Static paths first so they are not captured by "/:id".
router.get('/', validate(listNotesQuery, 'query'), asyncHandler(noteController.list));
router.get('/filters', asyncHandler(noteController.filters));
router.get('/my-uploads', requireAuth, validate(myUploadsQuery, 'query'), asyncHandler(noteController.myUploads));

router.post('/', requireFileAuth, uploadLimiter, noteUpload.single('file'), validate(createNoteSchema), asyncHandler(noteController.create));

router.get('/:id', validate(idParam, 'params'), optionalAuth, asyncHandler(noteController.getById));
router.put(
  '/:id',
  validate(idParam, 'params'),
  requireFileAuth,
  noteUpload.single('file'),
  validate(updateNoteSchema),
  asyncHandler(noteController.update),
);
router.delete('/:id', validate(idParam, 'params'), requireAuth, asyncHandler(noteController.remove));
router.get('/:id/download', validate(idParam, 'params'), requireFileAuth, asyncHandler(noteController.download));
router.get('/:id/preview', validate(idParam, 'params'), requireFileAuth, asyncHandler(noteController.preview));

// Reviews
router.get('/:id/reviews', validate(idParam, 'params'), validate(listReviewsQuery, 'query'), optionalAuth, asyncHandler(reviewController.list));
router.post('/:id/reviews', validate(idParam, 'params'), requireAuth, reviewLimiter, validate(upsertReviewSchema), asyncHandler(reviewController.upsert));
router.delete('/:id/reviews/me', validate(idParam, 'params'), requireAuth, asyncHandler(reviewController.removeMine));

export default router;
