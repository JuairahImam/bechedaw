import { Router } from 'express';

import * as categoryController from '../controllers/category.controller.js';

/** Public read-only category discovery. */
export const createCategoryRouter = (): Router => {
  const router = Router();

  router.get('/', categoryController.listCategories);
  router.get('/slug/:slug', categoryController.getCategoryBySlug);
  router.get('/:id', categoryController.getCategoryById);

  return router;
};
