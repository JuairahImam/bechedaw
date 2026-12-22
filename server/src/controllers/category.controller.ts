import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import * as categoryService from '../services/category.service.js';
import { parseObjectId } from '../validation/schemas.js';
import { slugParamSchema } from '../validation/category.schemas.js';
import { parseOrThrow } from '../validation/schemas.js';

export const listCategories = asyncHandler(async (_req: Request, res: Response) => {
  const result = await categoryService.listActiveCategories();
  res.status(200).json({ success: true, data: result });
});

export const getCategoryById = asyncHandler(async (req: Request, res: Response) => {
  const category = await categoryService.getActiveCategoryById(parseObjectId(req.params.id));
  res.status(200).json({ success: true, data: { category } });
});

export const getCategoryBySlug = asyncHandler(async (req: Request, res: Response) => {
  const slug = parseOrThrow(slugParamSchema, req.params.slug);
  const category = await categoryService.getActiveCategoryBySlug(slug);
  res.status(200).json({ success: true, data: { category } });
});
