import type { Request, Response } from 'express';

import { asyncHandler } from '../lib/async-handler.js';
import * as categoryService from '../services/category.service.js';
import { parseCreateCategory, parseUpdateCategory } from '../validation/category.schemas.js';
import { parseObjectId } from '../validation/schemas.js';

export const listCategories = asyncHandler(async (_req: Request, res: Response) => {
  const categories = await categoryService.listAllCategoriesForAdmin();
  res.status(200).json({ success: true, data: { categories } });
});

export const createCategory = asyncHandler(async (req: Request, res: Response) => {
  const category = await categoryService.createCategory(parseCreateCategory(req.body));
  res.status(201).json({ success: true, data: { category } });
});

export const updateCategory = asyncHandler(async (req: Request, res: Response) => {
  const category = await categoryService.updateCategory(
    parseObjectId(req.params.id),
    parseUpdateCategory(req.body),
  );
  res.status(200).json({ success: true, data: { category } });
});

export const deleteCategory = asyncHandler(async (req: Request, res: Response) => {
  const result = await categoryService.deleteCategory(parseObjectId(req.params.id));
  res.status(200).json({ success: true, data: result });
});
