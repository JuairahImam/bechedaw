import { Router } from 'express';

import * as adminCategoryController from '../controllers/admin-category.controller.js';

/** Admin category management; mounted behind authenticateJWT + authorize('ADMIN'). */
export const createAdminCategoryRouter = (): Router => {
  const router = Router();

  router.get('/', adminCategoryController.listCategories);
  router.post('/', adminCategoryController.createCategory);
  router.patch('/:id', adminCategoryController.updateCategory);
  router.delete('/:id', adminCategoryController.deleteCategory);

  return router;
};
