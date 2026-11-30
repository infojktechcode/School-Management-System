import { Router, type Router as ExpressRouter } from 'express';
import { feeCategoryController } from './fee-category.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateFeeCategoryDto, UpdateFeeCategoryDto, FeeCategoryQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get('/', requirePermissions('fee_category:read'), validate(FeeCategoryQueryDto, 'query'), feeCategoryController.findAll);
router.get('/:id', requirePermissions('fee_category:read'), feeCategoryController.findById);
router.post('/', requirePermissions('fee_category:create'), validate(CreateFeeCategoryDto), feeCategoryController.create);
router.patch('/:id', requirePermissions('fee_category:update'), validate(UpdateFeeCategoryDto), feeCategoryController.update);
router.delete('/:id', requirePermissions('fee_category:delete'), feeCategoryController.softDelete);

export { router as feeCategoryRoutes };
