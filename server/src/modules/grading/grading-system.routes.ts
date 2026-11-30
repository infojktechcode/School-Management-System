import { Router, type Router as ExpressRouter } from 'express';
import { gradingSystemController } from './grading-system.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateGradingSystemDto, UpdateGradingSystemDto, GradingSystemQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get('/', requirePermissions('grading_system:read'), validate(GradingSystemQueryDto, 'query'), gradingSystemController.findAll);
router.get('/:id', requirePermissions('grading_system:read'), gradingSystemController.findById);
router.post('/', requirePermissions('grading_system:create'), validate(CreateGradingSystemDto), gradingSystemController.create);
router.patch('/:id', requirePermissions('grading_system:update'), validate(UpdateGradingSystemDto), gradingSystemController.update);
router.patch('/:id/default', requirePermissions('grading_system:update'), gradingSystemController.setDefault);
router.delete('/:id', requirePermissions('grading_system:delete'), gradingSystemController.softDelete);

export { router as gradingSystemRoutes };