import { Router, type RequestHandler } from 'express';
import multer from 'multer';

import * as uploadController from '../controllers/upload.controller.js';
import { ApiError, badRequest } from '../lib/http-error.js';
import { authenticateJWT, rejectBannedUser } from '../middlewares/authorize.js';
import { createRateLimiter } from '../middlewares/rate-limit.js';

// Multer parses multipart bodies in memory; files are forwarded to the
// configured remote provider and never written to the server filesystem.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
});

const acceptSingleFile: RequestHandler = (req, res, next) => {
  upload.single('file')(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        next(new ApiError(413, 'FILE_TOO_LARGE', 'File exceeds the 10 MB upload limit'));
        return;
      }
      next(
        badRequest(
          error.code === 'LIMIT_UNEXPECTED_FILE'
            ? 'Unexpected file field; use the multipart field "file"'
            : error.message,
          'INVALID_UPLOAD',
        ),
      );
      return;
    }
    next(error);
  });
};

export const createUploadRouter = (): Router => {
  const router = Router();
  const limiter = createRateLimiter({ windowMs: 60_000, max: 30 });

  router.use(authenticateJWT, rejectBannedUser, limiter);
  router.post('/image', acceptSingleFile, uploadController.uploadImage);
  router.post('/document', acceptSingleFile, uploadController.uploadDocument);

  return router;
};
