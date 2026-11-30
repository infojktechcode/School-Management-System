import { Router, type Router as ExpressRouter } from 'express';
import { gradingScaleController } from './grading-scale.controller.js';
import { authenticate } from '../../middleware/auth.js';
import { requirePermissions } from '../../middleware/authorization.js';
import { requireTenant } from '../../middleware/tenant.js';
import { validate } from '../../middleware/validation.js';
import { CreateGradingScaleDto, UpdateGradingScaleDto, GradingScaleQueryDto } from '@school-mgmt/shared';

const router: ExpressRouter = Router();
router.use(authenticate);
router.use(requireTenant);

router.get('/', requirePermissions('grading_scale:read'), validate(GradingScaleQueryDto, 'query'), gradingScaleController.findAll);
router.get('/:id', requirePermissions('grading_scale:read'), gradingScaleController.findById);
router.post('/', requirePermissions('grading_scale:create'), validate(CreateGradingScaleDto), gradingScaleController.create);
router.patch('/:id', requirePermissions('grading_scale:update'), validate(UpdateGradingScaleDto), gradingScaleController.update);
router.delete('/:id', requirePermissions('grading_scale:delete'), gradingScaleController.softDelete);

export { router as gradingScaleRoutes };