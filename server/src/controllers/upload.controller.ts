import type { Request, Response } from 'express';

import { currentUserId } from '../lib/current-user.js';
import { asyncHandler } from '../lib/async-handler.js';
import * as uploadService from '../services/upload.service.js';

export const uploadImage = asyncHandler(async (req: Request, res: Response) => {
  const upload = await uploadService.uploadFile(req.file, 'image');
  res.status(201).json({ success: true, data: { upload } });
});

export const uploadDocument = asyncHandler(async (req: Request, res: Response) => {
  const upload = await uploadService.uploadFile(req.file, 'document', currentUserId(req));
  res.status(201).json({ success: true, data: { upload } });
});
