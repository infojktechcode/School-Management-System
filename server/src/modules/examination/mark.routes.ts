import { Router, type Router as ExpressRouter } from 'express';
import { markController } from './mark.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateMarkDto, BulkMarkDto, UpdateMarkDto, MarkQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get('/', requirePermissions('mark:read'), validate(MarkQueryDto, 'query'), markController.findAll);
router.get('/:id', requirePermissions('mark:read'), markController.findById);
router.post('/', requirePermissions('mark:create'), validate(CreateMarkDto), markController.create);
router.post('/bulk', requirePermissions('mark:bulk_create'), validate(BulkMarkDto), markController.createBulk);
router.patch('/:id', requirePermissions('mark:update'), validate(UpdateMarkDto), markController.update);
router.delete('/:id', requirePermissions('mark:delete'), markController.softDelete);

export { router as markRoutes };